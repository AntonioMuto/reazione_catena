// Avvia Node.js (libnode) dentro l'app: esegue lo stesso server.js usato sul computer.
#include <jni.h>
#include <string>
#include <vector>
#include "node.h"

extern "C" JNIEXPORT jint JNICALL
Java_it_reazione_gioco_MainActivity_avviaNode(JNIEnv* env, jclass, jobjectArray argomenti) {
    jsize n = env->GetArrayLength(argomenti);
    std::vector<std::string> testi;
    size_t totale = 0;
    for (jsize i = 0; i < n; i++) {
        jstring s = (jstring) env->GetObjectArrayElement(argomenti, i);
        const char* c = env->GetStringUTFChars(s, nullptr);
        testi.emplace_back(c);
        totale += testi.back().size() + 1;
        env->ReleaseStringUTFChars(s, c);
    }
    // Node pretende che gli argomenti siano contigui in memoria.
    std::vector<char> blocco(totale);
    std::vector<char*> argv;
    char* p = blocco.data();
    for (const std::string& t : testi) {
        argv.push_back(p);
        t.copy(p, t.size());
        p[t.size()] = '\0';
        p += t.size() + 1;
    }
    argv.push_back(nullptr);
    return node::Start((int) n, argv.data());
}
