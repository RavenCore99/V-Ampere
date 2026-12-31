// Transfer DMA-BUF descriptors independently of Node's buffered frame stream.
#include <node_api.h>
#include <sys/socket.h>
#include <unistd.h>

static napi_value pair(napi_env env,napi_callback_info) {
    int fd[2];
    if (socketpair(AF_UNIX,SOCK_DGRAM|SOCK_CLOEXEC,0,fd)) {
        napi_throw_error(env,nullptr,"Cannot create texture socket");
        return nullptr;
    }
    napi_value array,value;
    napi_create_array_with_length(env,2,&array);
    for (unsigned i=0;i<2;i++){
        napi_create_int32(env,fd[i],&value);
        napi_set_element(env,array,i,value);
    }
    return array;
}
static napi_value receive(napi_env env,napi_callback_info info) {
    size_t count=1;
    napi_value arg,result;
    int socket=-1,fd=-1;
    napi_get_cb_info(env,info,&count,&arg,nullptr,nullptr);
    if (count) napi_get_value_int32(env,arg,&socket);
    char byte;
    iovec data{&byte,1};
    alignas(cmsghdr) char control[CMSG_SPACE(sizeof(int))]{};
    msghdr msg{};
    msg.msg_iov=&data;
    msg.msg_iovlen=1;
    msg.msg_control=control;
    msg.msg_controllen=sizeof control;
    if (recvmsg(socket,&msg,MSG_DONTWAIT|MSG_CMSG_CLOEXEC)==1) {
        auto c=CMSG_FIRSTHDR(&msg);
        if (c && c->cmsg_level==SOL_SOCKET && c->cmsg_type==SCM_RIGHTS && c->cmsg_len==CMSG_LEN(sizeof(int)))
            __builtin_memcpy(&fd,CMSG_DATA(c),sizeof fd);
    }
    napi_create_int32(env,fd,&result);
    return result;
}
NAPI_MODULE_INIT(){
    napi_property_descriptor descriptors[]={
        {"pair",nullptr,pair,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"receive",nullptr,receive,nullptr,nullptr,nullptr,napi_default,nullptr}
    };
    napi_define_properties(env,exports,2,descriptors);
    return exports;
}
