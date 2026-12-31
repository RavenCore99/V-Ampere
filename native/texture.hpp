// Optional Linux lab backend. EGL shares an exported RGBA8 target with Chromium.
#include <epoxy/gl.h>
#include <epoxy/egl.h>
#include <gbm.h>
#include <mpv/render_gl.h>
#include <sys/socket.h>
#include <fcntl.h>
#include <cstring>

struct Texture {
    struct Slot {
        int dma=-1;
        EGLuint64KHR modifier=0;
        int stride=0,offset=0,format=0;
        EGLImageKHR image=nullptr;
        GLuint tex=0,target=0;
        int w=0,h=0;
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
    bool init(const char* path){
        device=open(path,O_RDWR|O_CLOEXEC);
        if(device<0 || !(gbm=gbm_create_device(device)))return false;
        display=eglGetPlatformDisplayEXT(EGL_PLATFORM_GBM_KHR,gbm,nullptr);
        if(!display || !eglInitialize(display,nullptr,nullptr) || !eglBindAPI(EGL_OPENGL_API))return false;
        if(!epoxy_has_egl_extension(display,"EGL_MESA_image_dma_buf_export"))return false;
        context=eglCreateContext(display,EGL_NO_CONFIG_KHR,EGL_NO_CONTEXT,nullptr);
        if(!context || !eglMakeCurrent(display,EGL_NO_SURFACE,EGL_NO_SURFACE,context))return false;
        std::cerr<<"Texture device: "<<glGetString(GL_RENDERER)<<std::endl;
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
        auto& [dma,modifier,stride,offset,format,image,tex,target,w,h]=slot;
        if(target)glDeleteFramebuffers(1,&target);
        if(tex)glDeleteTextures(1,&tex);
        if(image)eglDestroyImageKHR(display,image);
        if(dma>=0)close(dma);
        slot=Slot{};
    }
    bool allocate(int width,int height){
        auto& [dma,modifier,stride,offset,format,image,tex,target,w,h]=slots[cursor];
        if(w==width && h==height)return true;
        clear(slots[cursor]);
        w=width; h=height;
        glGenTextures(1,&tex);
        glBindTexture(GL_TEXTURE_2D,tex);
        glTexStorage2D(GL_TEXTURE_2D,1,GL_RGBA8,w,h);
        EGLint attrs[]={EGL_GL_TEXTURE_LEVEL_KHR,0,EGL_NONE};
        image=eglCreateImageKHR(display,context,EGL_GL_TEXTURE_2D_KHR,
            reinterpret_cast<EGLClientBuffer>(uintptr_t(tex)),attrs);
        if(!image)return false;
        int planes=0;
        if(!eglExportDMABUFImageQueryMESA(display,image,&format,&planes,&modifier) || planes!=1)return false;
        if(!eglExportDMABUFImageMESA(display,image,&dma,&stride,&offset))return false;
        std::cerr<<"DMA format "<<std::hex<<format<<" mod "<<modifier<<std::dec<<" stride "<<stride<<std::endl;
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
        const auto& [dma,modifier,stride,offset,format,image,tex,target,w,h]=slots[cursor];
        if(!allocate(size[0],size[1]))return false;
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
        const auto& [dma,modifier,stride,offset,format,image,tex,target,w,h]=slots[cursor];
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
