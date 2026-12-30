// One libmpv instance per selected file. Commands and status are line based.
// FD 3 carries width, height (little-endian uint32) and opaque RGBA pixels.
#include <mpv/client.h>
#include <mpv/render.h>
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <poll.h>
#include <string>
#include <unistd.h>
#include <vector>

static std::atomic<bool> redraw{false};
static void notify(void*) { redraw = true; }

static bool send_all(const void* data, size_t size) {
    auto p = static_cast<const char*>(data);
    while (size) {
        auto n = write(3, p, size);
        if (n < 0 && errno == EINTR) continue;
        if (n <= 0) return false;
        p += n;
        size -= n;
    }
    return true;
}

static double number(mpv_handle* mp, const char* key) {
    double value = 0;
    return mpv_get_property(mp, key, MPV_FORMAT_DOUBLE, &value) < 0 ? 0 : value;
}

// Keep libmpv track IDs separate from the FFmpeg stream index used by the meter.
static void list_tracks(mpv_handle* mp) {
    int chapters = std::min(4096., number(mp, "chapter-list/count"));
    for (int i = 0; i < chapters; ++i) {
        auto prefix = "chapter-list/" + std::to_string(i) + "/";
        char* raw = mpv_get_property_string(mp, (prefix+"title").c_str());
        std::string title = raw ? raw : "";
        mpv_free(raw);
        for (char& c : title) if (static_cast<unsigned char>(c)<32) c=' ';
        std::cout << "chapter " << number(mp,(prefix+"time").c_str()) << '\t'
                  << title.substr(0,256) << std::endl;
    }
    int count = number(mp, "track-list/count");
    for (int i = 0; i < count; ++i) {
        auto prefix = "track-list/" + std::to_string(i) + "/";
        auto field = [&](const char* name) {
            char* raw = mpv_get_property_string(mp, (prefix + name).c_str());
            std::string value = raw ? raw : "";
            mpv_free(raw);
            for (char& c : value) if (static_cast<unsigned char>(c) < 32) c = ' ';
            return value;
        };
        auto type = field("type");
        if (type != "audio" && type != "sub") continue;
        std::cout << "track " << type << '\t' << field("id") << '\t' << field("lang")
                  << '\t' << field("codec") << '\t' << field("forced") << '\t'
                  << field("title").substr(0, 256) << std::endl;
    }
}

int main(int argc, char** argv) {
    if (argc != 5 && argc != 6) return 1;
    const std::string source(argv[1]);
    const bool network = source.starts_with("https://") || source.starts_with("http://");
    if (!network && !source.starts_with('/')) return 1;
    auto mp = mpv_create();
    if (!mp) return 2;
    mpv_set_option_string(mp, "config", "no");
    mpv_set_option_string(mp, "load-scripts", "no");
    mpv_set_option_string(mp, "terminal", "no");
    mpv_set_option_string(mp, "vo", "libmpv");
    mpv_set_option_string(mp, "hwdec", "auto-safe");
    mpv_set_option_string(mp, "audio-display", "no");
    if (network) {
        if (mpv_set_option_string(mp, "access-references", "no") < 0 ||
            mpv_set_option_string(mp, "autoload-files", "no") < 0 ||
            mpv_set_option_string(mp, "ytdl", "no") < 0) return 8;
    }
    double mix = argc == 6 ? 0 : 1;
    mpv_set_option_string(mp, "volume", mix ? argv[2] : "0");
    mpv_set_option_string(mp, "mute", argv[3]);
    if (std::getenv("V_AMPERE_TEST_AUDIO")) mpv_set_option_string(mp, "ao", "null");
    if (*argv[4]) {
        std::string af = std::string("lavfi=[") + argv[4] + "]";
        if (mpv_set_option_string(mp, "af", af.c_str()) < 0) return 7;
    }
    if (mpv_initialize(mp) < 0) return 3;
    mpv_render_context* renderer = nullptr;
    mpv_render_param init[] = {
        {MPV_RENDER_PARAM_API_TYPE, const_cast<char*>(MPV_RENDER_API_TYPE_SW)}, {}
    };
    if (mpv_render_context_create(&renderer, mp, init) < 0) return 4;
    mpv_render_context_set_update_callback(renderer, notify, nullptr);
    const char* load[] = {"loadfile", argv[1], nullptr};
    if (mpv_command_async(mp, 0, load) < 0) return 5;
    std::cout.precision(15);
    std::string pending, seek_target;
    std::vector<uint8_t> pixels;
    int size[2] = {};
    bool ready = false, credit = true, dirty = false, running = true;
    int64_t next = 0;
    // Keep the user's slider separate from mpv's temporary playback gain.
    double volume = std::stod(argv[2]), fade = 1;
    bool fadingOut = false;
    int64_t lastFade = 0;
    auto applyVolume = [&]() {
        // mpv's volume slider is cubic. Mix coefficients are linear amplitudes.
        double level = volume * fade * std::cbrt(mix);
        mpv_set_property(mp, "volume", MPV_FORMAT_DOUBLE, &level);
    };
    int maxWidth = 1280, maxHeight = 720;
    auto resize = [&]() {
        const double w = number(mp, "dwidth"), h = number(mp, "dheight");
        if (!(w > 0 && h > 0 && std::isfinite(w) && std::isfinite(h))) return;
        const double scale = std::min({1., maxWidth/w, maxHeight/h});
        const int width = std::clamp(int(std::round(w*scale)), 1, maxWidth);
        const int height = std::clamp(int(std::round(h*scale)), 1, maxHeight);
        if (width == size[0] && height == size[1]) return;
        size[0] = width;
        size[1] = height;
        pixels.resize(width*height*4);
        dirty = true; // Repaint even when paused, subject to the same frame credit.
    };
    while (running) {
        pollfd input{STDIN_FILENO, POLLIN, 0};
        if (poll(&input, 1, 5) > 0) {
            char buf[4096];
            auto n = read(0, buf, sizeof buf);
            if (n <= 0) break;
            pending.append(buf, n);
            size_t end;
            while ((end = pending.find('\n')) != std::string::npos) {
                auto cmd = pending.substr(0, end);
                pending.erase(0, end + 1);
                if (cmd == "ack") { credit = true; continue; }
                else if (cmd.starts_with("viewport ")) {
                    int w, h;
                    if (std::sscanf(cmd.c_str(), "viewport %d %d", &w, &h) == 2 &&
                        w > 0 && w <= 3840 && h > 0 && h <= 2160) {
                        maxWidth = w;
                        maxHeight = h;
                        if (ready) resize();
                    }
                    continue;
                }
                else if (cmd.starts_with("mix ")) {
                    double gain;
                    if (std::sscanf(cmd.c_str()+4, "%lf", &gain)==1 && std::isfinite(gain)) {
                        mix = std::clamp(gain, 0., 1.);
                        applyVolume();
                    }
                    continue;
                }
                else if (cmd == "toggle") {
                    if (!ready || number(mp, "vid") > 0) {
                        mpv_command_string(mp, "cycle pause");
                    } else {
                        int paused = 0;
                        mpv_get_property(mp, "pause", MPV_FORMAT_FLAG, &paused);
                        fadingOut = !paused && !fadingOut;
                        lastFade = mpv_get_time_us(mp);
                        if (paused) {
                            fade = 0;
                            applyVolume();
                            mpv_set_property_string(mp, "pause", "no");
                        }
                    }
                }
                else if (cmd == "mute") mpv_command_string(mp, "cycle mute");
                else if (cmd.starts_with("aid ") || cmd.starts_with("sid ")) {
                    mpv_set_property_string(mp, cmd.substr(0,3).c_str(), cmd.c_str()+4);
                }
                else if (cmd.starts_with("audio-delay ") || cmd.starts_with("sub-delay ")) {
                    auto space = cmd.find(' ');
                    mpv_set_property_string(mp, cmd.substr(0,space).c_str(), cmd.c_str()+space+1);
                }
                else if (cmd == "frame-step") mpv_command_string(mp, "frame-step");
                else if (cmd.starts_with("eq ")) {
                    std::string af = cmd.size() == 3 ? "" : "lavfi=[" + cmd.substr(3) + "]";
                    int result = mpv_set_property_string(mp, "af", af.c_str());
                    std::cout << (result < 0 ? "eq-error" : "eq-ok") << std::endl;
                }
                else if (cmd.starts_with("volume ")) {
                    double requested;
                    if (std::sscanf(cmd.c_str()+7, "%lf", &requested)==1 && std::isfinite(requested)) {
                        volume = std::clamp(requested, 0., 100.);
                        applyVolume();
                    }
                }
                else if (cmd.starts_with("seek ")) {
                    seek_target = cmd.substr(5);
                }
                next = 0;
            }
        }
        if (lastFade) {
            const auto now = mpv_get_time_us(mp);
            const double step = (now - lastFade) / 280000.;
            lastFade = now;
            fade = std::clamp(fade + (fadingOut ? -step : step), 0., 1.);
            applyVolume();
            if (fadingOut && fade == 0) {
                mpv_set_property_string(mp, "pause", "yes");
                fadingOut = false;
                lastFade = next = 0;
            } else if (!fadingOut && fade == 1) lastFade = 0;
        }
        for (;;) {
            auto ev = mpv_wait_event(mp, 0);
            if (ev->event_id == MPV_EVENT_NONE) break;
            if (ev->event_id == MPV_EVENT_FILE_LOADED) {
                ready = true;
                list_tracks(mp);
            }
            if (ev->event_id == MPV_EVENT_SEEK) {
                std::cout << "seeking" << std::endl;
                next = 0;
            }
            if (ev->event_id == MPV_EVENT_VIDEO_RECONFIG) {
                resize();
                dirty = true;
            }
            if (ev->event_id == MPV_EVENT_END_FILE) {
                auto end = static_cast<mpv_event_end_file*>(ev->data);
                std::cout << (end->reason == MPV_END_FILE_REASON_EOF ? "ended" : "error") << std::endl;
                running = false;
            }
            if (ev->event_id == MPV_EVENT_SHUTDOWN) running = false;
        }
        if (!running) break;
        // Keep the latest request through startup. libmpv rejects seeks before FILE_LOADED.
        if (ready && !seek_target.empty()) {
            const char* args[] = {"seek", seek_target.c_str(), "absolute+exact", nullptr};
            mpv_command_async(mp, 1, args);
            seek_target.clear();
        }
        if (redraw.exchange(false) && (mpv_render_context_update(renderer) & MPV_RENDER_UPDATE_FRAME))
            dirty = true;
        if (dirty && credit && !pixels.empty()) {
            size_t stride = size[0]*4;
            mpv_render_param params[] = {
                {MPV_RENDER_PARAM_SW_SIZE, size},
                {MPV_RENDER_PARAM_SW_FORMAT, const_cast<char*>("rgb0")},
                {MPV_RENDER_PARAM_SW_STRIDE, &stride},
                {MPV_RENDER_PARAM_SW_POINTER, pixels.data()}, {}
            };
            if (mpv_render_context_render(renderer, params) < 0) return 6;
            for (size_t i = 3; i < pixels.size(); i += 4) pixels[i] = 255;
            if (!send_all(size, sizeof size) || !send_all(pixels.data(), pixels.size())) break;
            credit = dirty = false;
        }
        if (ready && mpv_get_time_us(mp) >= next) {
            int paused = 0, mute = 0;
            mpv_get_property(mp, "pause", MPV_FORMAT_FLAG, &paused);
            mpv_get_property(mp, "mute", MPV_FORMAT_FLAG, &mute);
            int64_t audio_index = -1;
            mpv_get_property(mp, "current-tracks/audio/ff-index", MPV_FORMAT_INT64, &audio_index);
            std::cout << "time " << number(mp, "time-pos") << ' ' << number(mp, "duration")
                      << ' ' << paused << ' ' << volume << ' ' << mute << ' ' << audio_index
                      << ' ' << number(mp, "current-tracks/audio/id") << ' ' << number(mp, "current-tracks/sub/id")
                      << ' ' << number(mp, "audio-delay") << ' ' << number(mp, "sub-delay")
                      << ' ' << number(mp, "audio-params/samplerate") << ' ' << number(mp, "audio-params/channel-count")
                      << ' ' << number(mp, "audio-bitrate") << ' ' << number(mp, "video-bitrate")
                      << ' ' << number(mp, "container-fps") << ' ' << number(mp, "frame-drop-count") << std::endl;
            next = mpv_get_time_us(mp) + 120000;
        }
    }
    mpv_render_context_free(renderer);
    mpv_terminate_destroy(mp);
}
