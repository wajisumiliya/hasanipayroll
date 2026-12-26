#ifndef ENDPOINT_H
#define ENDPOINT_H
#define HASANI_PRODUCTION_URL "https://hasaniworkhub.onrender.com/attendance-enrollment-v5"
/* Staging origin supplied by administrator. This validator cannot prove DB isolation. */
static int eq(const char *a,const char *b){while(*a&&*b&&*a==*b){a++;b++;}return *a==*b;}
static int len(const char *s){int n=0;while(s[n])n++;return n;}
static int suffix(const char *s,const char *tail){int n=len(s),k=len(tail);return n>=k&&eq(s+n-k,tail);}
static int alpha(char c){return (c>='a'&&c<='z')||(c>='A'&&c<='Z');}
static int digit(char c){return c>='0'&&c<='9';}
static char lower(char c){return c>='A'&&c<='Z'?c+('a'-'A'):c;}
/* Only HTTPS DNS origins. No paths, userinfo, query, fragment, port, IP literal or known production host. */
static int endpoint(const char *input,char *output,int cap){
 const char *prefix="https://",*path="/attendance-enrollment-v5";char host[254];
 int n=0,seg=0,dots=0,lastAlpha=0;
 if(!input||!output||cap<1)return 0;
 for(int i=0;i<8;i++)if(!input[i]||lower(input[i])!=prefix[i])return 0;
 const char *p=input+8;
 while(*p&&*p!='/'){
  char c=lower(*p++);
  if(n>=253)return 0;
  if(c=='.'){if(!seg||host[n-1]=='-')return 0;dots++;seg=0;lastAlpha=0;}
  else {if(!alpha(c)&&!digit(c)&&c!='-')return 0;if(!seg&&c=='-')return 0;if(++seg>63)return 0;if(alpha(c))lastAlpha=1;}
  host[n++]=c;
 }
 if(*p=='/')p++;
 if(*p||!n||!seg||!dots||!lastAlpha||host[n-1]=='-')return 0;
 host[n]=0;
 if(eq(host,"hasaniworkhub.onrender.com")||eq(host,"hasanihub.onrender.com")||eq(host,"hasanione.com")||suffix(host,".hasanione.com"))return 0;
 if(cap<=8+n+len(path))return 0;
 int i=0;for(int j=0;prefix[j];j++)output[i++]=prefix[j];
 for(int j=0;j<n;j++)output[i++]=host[j];
 for(int j=0;path[j];j++)output[i++]=path[j];
 output[i]=0;return 1;
}
#endif
