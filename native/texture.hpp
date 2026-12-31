// Optional Linux lab backend. EGL shares an exported RGBA8 target with Chromium.
#include <epoxy/gl.h>
#include <epoxy/egl.h>
#include <gbm.h>
#include <mpv/render_gl.h>
#include <sys/socket.h>
#include <fcntl.h>
#include <cstring>
#include <filesystem>

struct Texture {
    struct Slot {
        int dma=-1;
        EGLuint64KHR modifier=0;
        int stride=0,offset=0,format=0;
        EGLImageKHR image=nullptr;
        GLuint tex=0,target=0;
        int w=0,h=0;
        gbm_bo* bo=nullptr;
    };
    // One outstanding transfer, four storage slots. Avoid writing into the
    // compositor's most recent scanout while it retires an imported image.
    Slot slots[4];
    unsigned cursor=0;
    int device=-1;
    gbm_device* gbm=nullptr;
    EGLDisplay display=EGL_NO_DISPLAY;
    EGLContext context=EGL_NO_CONTEXT;
    GLuint small=0,sample=0;
    static constexpr int sw=192,sh=108;
    uint8_t reduced[sw*sh*4];
    static void* proc(void*,const char* name){return reinterpret_cast<void*>(eglGetProcAddress(name));}
    bool direct=false,canImport=false;
    bool error(const char* stage){
        std::cerr<<"DMA-BUF failed at "<<stage<<" EGL=0x"<<std::hex<<eglGetError()<<std::dec<<std::endl;
        return false;
    }
    bool initDevice(const char* path){
        // Bypass EGL's GBM platform without switching GPUs on hybrid laptops.
        auto has=[](const char* ext){return epoxy_has_egl_extension(EGL_NO_DISPLAY,ext);};
        if(!has("EGL_EXT_platform_device") || !(has("EGL_EXT_device_base") ||
            (has("EGL_EXT_device_enumeration") && has("EGL_EXT_device_query"))))
            return error("EGL device extensions");
        EGLint count=0;
        if(!eglQueryDevicesEXT(0,nullptr,&count) || count<=0)return error("eglQueryDevicesEXT count");
        std::vector<EGLDeviceEXT> devices(count);
        if(!eglQueryDevicesEXT(count,devices.data(),&count))return error("eglQueryDevicesEXT");
        namespace fs=std::filesystem;
        const auto sysDevice=[](const char* node){
            return fs::path("/sys/class/drm")/fs::path(node).filename()/"device";
        };
        for(int i=0;i<count;i++){
            const auto gpu=devices[i];
            const char* extensions=eglQueryDeviceStringEXT(gpu,EGL_EXTENSIONS);
            if(!extensions)continue;
            // Older libepoxy headers omit EGL_DRM_RENDER_NODE_FILE_EXT.
            constexpr EGLint renderNodeFile=0x3377;
            const char* node=strstr(extensions,"EGL_EXT_device_drm_render_node")?
                eglQueryDeviceStringEXT(gpu,renderNodeFile):nullptr;
            if(!node && strstr(extensions,"EGL_EXT_device_drm"))
                node=eglQueryDeviceStringEXT(gpu,EGL_DRM_DEVICE_FILE_EXT);
            std::error_code ec;
            if(!node || (strcmp(node,path) && !fs::equivalent(sysDevice(node),sysDevice(path),ec)))continue;
            std::cerr<<"DMA-BUF EGLDevice "<<node<<std::endl;
            display=eglGetPlatformDisplayEXT(EGL_PLATFORM_DEVICE_EXT,gpu,nullptr);
            if(!display || !eglInitialize(display,nullptr,nullptr))return error("eglInitialize device");
            return true;
        }
        return error("no matching EGLDevice");
    }
    bool init(const char* path){
        std::cerr<<"DMA-BUF node "<<path<<std::endl;
        device=open(path,O_RDWR|O_CLOEXEC);
        if(device<0){perror("DMA-BUF open");return false;}
        gbm=gbm_create_device(device);
        if(gbm && !std::getenv("AMP_TEST_EGL_DEVICE"))
            display=eglGetPlatformDisplayEXT(EGL_PLATFORM_GBM_KHR,gbm,nullptr);
        if(!display || !eglInitialize(display,nullptr,nullptr)){
            if(!std::getenv("AMP_TEST_EGL_DEVICE"))error(gbm?"eglInitialize GBM":"gbm_create_device");
            if(!initDevice(path))return false;
        }
        if(!eglBindAPI(EGL_OPENGL_API))return error("eglBindAPI");
        const bool exportable=epoxy_has_egl_extension(display,"EGL_MESA_image_dma_buf_export");
        direct=exportable && !std::getenv("AMP_TEST_GBM_IMPORT");
        context=eglCreateContext(display,EGL_NO_CONFIG_KHR,EGL_NO_CONTEXT,nullptr);
        if(!context){
            EGLint attrs[]={EGL_RENDERABLE_TYPE,EGL_OPENGL_BIT,EGL_SURFACE_TYPE,EGL_PBUFFER_BIT,EGL_NONE};
            EGLConfig config{};
            EGLint count=0;
            if(!eglChooseConfig(display,attrs,&config,1,&count)||!count)return error("eglChooseConfig");
            context=eglCreateContext(display,config,EGL_NO_CONTEXT,nullptr);
            if(!context)return error("eglCreateContext");
        }
        if(!eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,context))return error("eglMakeCurrent");
        canImport=gbm && epoxy_has_egl_extension(display,"EGL_EXT_image_dma_buf_import_modifiers") &&
                  epoxy_has_gl_extension("GL_OES_EGL_image");
        std::cerr<<"Texture device: "<<glGetString(GL_RENDERER)<<" export="<<exportable<<" import="<<canImport<<std::endl;
        if(!direct && !canImport)return error("DMA-BUF extensions");
        glGenFramebuffers(1,&small);
        glBindFramebuffer(GL_FRAMEBUFFER,small);
        glGenRenderbuffers(1,&sample);
        glBindRenderbuffer(GL_RENDERBUFFER,sample);
        glRenderbufferStorage(GL_RENDERBUFFER,GL_RGBA8,sw,sh);
        glFramebufferRenderbuffer(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_RENDERBUFFER,sample);
        bool ok=glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE;
        glBindFramebuffer(GL_FRAMEBUFFER,0);
        return ok;
    }
    void clear(Slot& slot){
        auto& [dma,modifier,stride,offset,format,image,tex,target,w,h,bo]=slot;
        if(target)glDeleteFramebuffers(1,&target);
        if(tex)glDeleteTextures(1,&tex);
        if(image)eglDestroyImageKHR(display,image);
        if(dma>=0)close(dma);
        if(bo)gbm_bo_destroy(bo);
        slot=Slot{};
    }
    bool allocate(int width,int height){
        auto& [dma,modifier,stride,offset,format,image,tex,target,w,h,bo]=slots[cursor];
        if(w==width && h==height)return true;
        clear(slots[cursor]);
        w=width; h=height;
        glGenTextures(1,&tex);
        glBindTexture(GL_TEXTURE_2D,tex);
        if(direct){
            glTexStorage2D(GL_TEXTURE_2D,1,GL_RGBA8,w,h);
            EGLint attrs[]={EGL_GL_TEXTURE_LEVEL_KHR,0,EGL_NONE};
            image=eglCreateImageKHR(display,context,EGL_GL_TEXTURE_2D_KHR,
                reinterpret_cast<EGLClientBuffer>(uintptr_t(tex)),attrs);
            if(!image)return error("eglCreateImageKHR texture");
            int planes=0;
            if(!eglExportDMABUFImageQueryMESA(display,image,&format,&planes,&modifier) || planes!=1)return error("eglExportDMABUFImageQueryMESA");
            if(!eglExportDMABUFImageMESA(display,image,&dma,&stride,&offset))return error("eglExportDMABUFImageMESA");
        }else{
            // Allocate the shareable plane first on EGL drivers without MESA export.
            format=GBM_FORMAT_ARGB8888;
            bo=gbm_bo_create(gbm,w,h,format,GBM_BO_USE_RENDERING);
            if(!bo || gbm_bo_get_plane_count(bo)!=1)return error("GBM single plane");
            dma=gbm_bo_get_fd(bo);
            if(dma<0)return error("gbm_bo_get_fd");
            modifier=gbm_bo_get_modifier(bo);
            stride=gbm_bo_get_stride(bo);
            offset=gbm_bo_get_offset(bo,0);
            EGLint attrs[]={EGL_WIDTH,w,EGL_HEIGHT,h,EGL_LINUX_DRM_FOURCC_EXT,format,
                EGL_DMA_BUF_PLANE0_FD_EXT,dma,EGL_DMA_BUF_PLANE0_OFFSET_EXT,offset,
                EGL_DMA_BUF_PLANE0_PITCH_EXT,stride,
                EGL_DMA_BUF_PLANE0_MODIFIER_LO_EXT,EGLint(modifier),
                EGL_DMA_BUF_PLANE0_MODIFIER_HI_EXT,EGLint(modifier>>32),EGL_NONE};
            image=eglCreateImageKHR(display,EGL_NO_CONTEXT,EGL_LINUX_DMA_BUF_EXT,nullptr,attrs);
            if(!image)return error("eglCreateImageKHR GBM");
            glEGLImageTargetTexture2DOES(GL_TEXTURE_2D,image);
            if(glGetError()!=GL_NO_ERROR)return error("glEGLImageTargetTexture2DOES");
        }
        std::cerr<<(direct?"EGL export":"GBM import")<<" DMA format "<<std::hex<<format<<" mod "<<modifier<<std::dec<<" stride "<<stride<<std::endl;
        if(format!=GBM_FORMAT_ARGB8888 && format!=GBM_FORMAT_ABGR8888)return false;
        glGenFramebuffers(1,&target);
        glBindFramebuffer(GL_FRAMEBUFFER,target);
        glFramebufferTexture2D(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_TEXTURE_2D,tex,0);
        bool ok=glCheckFramebufferStatus(GL_FRAMEBUFFER)==GL_FRAMEBUFFER_COMPLETE;
        glBindFramebuffer(GL_FRAMEBUFFER,0);
        return ok;
    }
    bool draw(mpv_render_context* renderer,int* size){
        cursor=(cursor+1)%4;
        const auto& [dma,modifier,stride,offset,format,image,tex,target,w,h,bo]=slots[cursor];
        if(!allocate(size[0],size[1])){
            if(!direct || !canImport)return error("framebuffer allocation");
            direct=false;
            clear(slots[cursor]);
            std::cerr<<"Retry with GBM import"<<std::endl;
            if(!allocate(size[0],size[1]))return error("GBM framebuffer allocation");
        }
        mpv_opengl_fbo fbo{int(target),w,h,GL_RGBA8};
        mpv_render_param params[]={{MPV_RENDER_PARAM_OPENGL_FBO,&fbo},{}};
        if(mpv_render_context_render(renderer,params)<0)return false;
        glBindFramebuffer(GL_READ_FRAMEBUFFER,target);
        glBindFramebuffer(GL_DRAW_FRAMEBUFFER,small);
        glBlitFramebuffer(0,0,w,h,0,0,sw,sh,GL_COLOR_BUFFER_BIT,GL_LINEAR);
        glBindFramebuffer(GL_FRAMEBUFFER,small);
        glReadPixels(0,0,sw,sh,GL_RGBA,GL_UNSIGNED_BYTE,reduced);
        glBindFramebuffer(GL_FRAMEBUFFER,0);
        return glGetError()==GL_NO_ERROR;
    }
    bool publish(){
        const auto& [dma,modifier,stride,offset,format,image,tex,target,w,h,bo]=slots[cursor];
        char byte=0;
        iovec data{&byte,1};
        alignas(cmsghdr) char control[CMSG_SPACE(sizeof(int))]{};
        msghdr msg{};
        msg.msg_iov=&data;
        msg.msg_iovlen=1;
        msg.msg_control=control;
        msg.msg_controllen=sizeof control;
        auto c=CMSG_FIRSTHDR(&msg);
        c->cmsg_level=SOL_SOCKET;
        c->cmsg_type=SCM_RIGHTS;
        c->cmsg_len=CMSG_LEN(sizeof(int));
        memcpy(CMSG_DATA(c),&dma,sizeof dma);
        uint32_t header[]={unsigned(w),unsigned(h),unsigned(stride),unsigned(offset),unsigned(modifier),unsigned(modifier>>32),unsigned(format==GBM_FORMAT_ABGR8888)};
        return sendmsg(4,&msg,MSG_NOSIGNAL)==1 && send_all(header,sizeof header) && send_all(reduced,sizeof reduced);
    }
    ~Texture(){
        for(auto& slot:slots)clear(slot);
        if(context){
            eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,EGL_NO_CONTEXT);
            eglDestroyContext(display,context);
        }
        if(display)eglTerminate(display);
        if(gbm)gbm_device_destroy(gbm);
        if(device>=0)close(device);
    }
};
