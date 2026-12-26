#include <stdio.h>
#include <assert.h>
#include "endpoint.h"
int main(void){
 assert(eq(HASANI_PRODUCTION_URL,"https://hasaniworkhub.onrender.com/attendance-enrollment-v5"));
 char out[320];const char *ok[]={"https://attendance-staging.example.com","HTTPS://ATTENDANCE-STAGING.EXAMPLE.COM/","https://staging.onrender.com"};
 for(int i=0;i<3;i++)assert(endpoint(ok[i],out,sizeof out));
 assert(endpoint(ok[1],out,sizeof out)&&eq(out,"https://attendance-staging.example.com/attendance-enrollment-v5"));
 const char *bad[]={"","https:","http://staging.example.com","https://hasaniworkhub.onrender.com","https://hasanihub.onrender.com/","https://www.hasanione.com","https://hasanione.com","https://staging.example.com:443","https://user@staging.example.com","https://127.0.0.1","https://staging.example.com/?x=1","https://staging.example.com/abc","https://staging.example.com#x","https://localhost","https://staging..example.com","https://-staging.example.com","https://staging.example.com\\x","https://staging.example.com//","https://staging.example.com ","file:///C:/test","https://staging.example.com."};
 for(int i=0;i<21;i++)assert(!endpoint(bad[i],out,sizeof out));
 assert(!endpoint(ok[0],out,10));puts("26 endpoint validation checks passed");return 0;
}
