/* Windows HQ enrollment companion; delegates sign-in to the trusted production or staging browser. */
#include "endpoint.h"
typedef unsigned int U;
typedef unsigned long long Q;
typedef long long L;
typedef int I;
typedef unsigned short S;
typedef void *P;
typedef const char *C;
typedef struct { I x,y; } POINT;
typedef struct { I left,top,right,bottom; } RECT;
typedef struct { P hwnd; U message; Q wParam; L lParam; U time; POINT pt; U lPrivate; } MSG;
typedef struct { P hdc; I erase; RECT rc; I restore,incupdate; unsigned char reserved[32]; } PAINTSTRUCT;
typedef struct { U size,style; L (*proc)(P,U,Q,L); I clsExtra,wndExtra; P instance,icon,cursor,background; C menu,name; P smallIcon; } WNDCLASS;
typedef struct { S year,month,weekday,day,hour,minute,second,millis; } TIME;
typedef struct { U size; I width,height; S planes,bits; U compression,sizeImage; I xppm,yppm; U colors,important; } BITMAP;
typedef struct { I x,y,w,h; } VIEW;
#define IMPORT extern
IMPORT P GetModuleHandleA(C);
IMPORT void ExitProcess(U);
IMPORT void GetLocalTime(TIME*);
IMPORT I SetProcessDPIAware(void);
IMPORT S RegisterClassExA(const WNDCLASS*);
IMPORT P CreateWindowExA(U,C,C,U,I,I,I,I,P,P,P,P);
IMPORT I ShowWindow(P,I);
IMPORT I UpdateWindow(P);
IMPORT I GetMessageA(MSG*,P,U,U);
IMPORT I TranslateMessage(const MSG*);
IMPORT L DispatchMessageA(const MSG*);
IMPORT L DefWindowProcA(P,U,Q,L);
IMPORT void PostQuitMessage(I);
IMPORT I DestroyWindow(P);
IMPORT Q SetTimer(P,Q,U,P);
IMPORT I KillTimer(P,Q);
IMPORT I InvalidateRect(P,const RECT*,I);
IMPORT P BeginPaint(P,PAINTSTRUCT*);
IMPORT I EndPaint(P,const PAINTSTRUCT*);
IMPORT I GetClientRect(P,RECT*);
IMPORT P LoadCursorA(P,P);
IMPORT I FillRect(P,const RECT*,P);
IMPORT P CreateSolidBrush(U);
IMPORT I DeleteObject(P);
IMPORT P CreateCompatibleDC(P);
IMPORT P CreateCompatibleBitmap(P,I,I);
IMPORT P SelectObject(P,P);
IMPORT I DeleteDC(P);
IMPORT I BitBlt(P,I,I,I,I,P,I,I,U);
IMPORT I SetStretchBltMode(P,I);
IMPORT I StretchDIBits(P,I,I,I,I,I,I,I,I,const void*,const BITMAP*,U,U);
IMPORT I SetBkMode(P,I);
IMPORT U SetTextColor(P,U);
IMPORT P CreateFontA(I,I,I,I,I,U,U,U,U,U,U,U,U,C);
IMPORT I TextOutA(P,I,I,C,I);
IMPORT I SetWindowTextA(P,C);
IMPORT I GetWindowTextA(P,char*,I);
IMPORT I GetWindowTextLengthA(P);
IMPORT I MoveWindow(P,I,I,I,I,I);
IMPORT L SendMessageA(P,U,Q,L);
IMPORT I MessageBoxA(P,C,C,U);
IMPORT P ShellExecuteA(P,C,C,C,C,I);
IMPORT I CoInitializeEx(P,U);
IMPORT void CoUninitialize(void);
IMPORT I SCardEstablishContext(U,P,P,Q*);
IMPORT I SCardListReadersA(Q,C,char*,U*);
IMPORT I SCardReleaseContext(Q);
extern const unsigned char welcome_img[],preview_img[];
static I page;
static const BITMAP bitmap={40,1280,-720,1,32,0,3686400,0,0,0,0};

static I scale(I n,I w){return n*w/1280;}
static VIEW viewport(I w,I h){VIEW v={0,0,w,h};if(w*720>h*1280){v.w=h*1280/720;v.x=(w-v.w)/2;}else{v.h=w*720/1280;v.y=(h-v.h)/2;}return v;}
static void label(P dc,VIEW v,I x,I y,I size,I weight,U color,C txt){
 P f=CreateFontA(-scale(size,v.w),0,0,0,weight,0,0,0,1,0,0,5,0,"Segoe UI");
 if(!f)return;
 P old=SelectObject(dc,f);SetBkMode(dc,1);SetTextColor(dc,color);TextOutA(dc,v.x+scale(x,v.w),v.y+scale(y,v.w),txt,len(txt));SelectObject(dc,old);DeleteObject(f);
}

static P edit,launch,reader,production,uiFont;
static C message="Open the Hasani production console, or enter an isolated staging origin.";
static C hardware="Reader check has not been run.";
static void layout(P hwnd,I w,I h){
 VIEW v=viewport(w,h);if(v.w<1||v.h<1||!edit)return;
 MoveWindow(production,v.x+scale(900,v.w),v.y+scale(174,v.w),scale(282,v.w),scale(51,v.w),1);
 MoveWindow(edit,v.x+scale(96,v.w),v.y+scale(350,v.w),scale(670,v.w),scale(46,v.w),1);
 MoveWindow(launch,v.x+scale(782,v.w),v.y+scale(350,v.w),scale(207,v.w),scale(46,v.w),1);
 MoveWindow(reader,v.x+scale(1000,v.w),v.y+scale(350,v.w),scale(183,v.w),scale(46,v.w),1);
 P font=CreateFontA(-scale(17,v.w),0,0,0,500,0,0,0,1,0,0,5,0,"Segoe UI");
 if(font){SendMessageA(production,0x30,(Q)font,1);SendMessageA(edit,0x30,(Q)font,1);SendMessageA(launch,0x30,(Q)font,1);SendMessageA(reader,0x30,(Q)font,1);if(uiFont)DeleteObject(uiFont);uiFont=font;}
}
static void refresh(P hwnd){InvalidateRect(hwnd,0,0);}
static void openEnrollment(P hwnd){
 char src[300],url[340],confirm[490];I n=GetWindowTextLengthA(edit);
 if(n<=0||n>253+8+1){message="Enter a valid HTTPS staging origin.";refresh(hwnd);return;}
 GetWindowTextA(edit,src,sizeof src);
 if(!endpoint(src,url,sizeof url)){message="Invalid or blocked origin. Enter a separate HTTPS staging host only.";refresh(hwnd);return;}
 char *t=confirm;C a="Open this exact URL in your browser?\n\n";
 while(*a)*t++=*a++;a=url;while(*a)*t++=*a++;
 a="\n\nConfirm this server uses an isolated staging database. Never enter credentials on an untrusted host.";while(*a)*t++=*a++;*t=0;
 if(MessageBoxA(hwnd,confirm,"Confirm staging server",0x24|0x100)!=6){message="Launch cancelled.";refresh(hwnd);return;}
 L result=(L)ShellExecuteA(hwnd,"open",url,0,0,1);
 message=result>32?"Browser opened. Server availability and isolated DB must be verified there.":"Browser launch failed. Confirm Windows has a default browser.";
 refresh(hwnd);
}
static void openProduction(P hwnd){
 if(MessageBoxA(hwnd,"Open the official Hasani production enrollment portal?\n\nhttps://hasaniworkhub.onrender.com/attendance-enrollment-v5\n\nExisting production permissions apply. Do not use production for testing.","Confirm production portal",0x24|0x100)!=6){message="Launch cancelled.";refresh(hwnd);return;}
 L result=(L)ShellExecuteA(hwnd,"open",HASANI_PRODUCTION_URL,0,0,1);
 message=result>32?"Official production portal opened. Sign in through your browser.":"Browser launch failed. Confirm Windows has a default browser.";
 refresh(hwnd);
}
static void checkReaders(P hwnd){
 Q context=0;I ret=SCardEstablishContext(0,0,0,&context);
 if(ret){hardware="Windows smart-card service unavailable. No reader confirmed.";refresh(hwnd);return;}
 U n=0;ret=SCardListReadersA(context,0,0,&n);SCardReleaseContext(context);
 if((U)ret==0x8010002eU||(!ret&&n<=1))hardware="No Windows PC/SC smart-card reader found.";
 else if(!ret&&n>1)hardware="PC/SC reader detected. NFC compatibility and card reading still require testing.";
 else hardware="Reader enumeration unavailable. Check Windows services and drivers.";
 refresh(hwnd);
}
static void draw(P dc,I w,I h){
 RECT r={0,0,w,h};P brush=CreateSolidBrush(0x00100b08);FillRect(dc,&r,brush);DeleteObject(brush);
 VIEW v=viewport(w,h);if(v.w<1||v.h<1)return;
 SetStretchBltMode(dc,4);StretchDIBits(dc,v.x,v.y,v.w,v.h,0,0,1280,720,welcome_img,&bitmap,0,0x00cc0020);
 label(dc,v,96,411,14,500,0x0087cbed,message);
 label(dc,v,70,598,15,500,0x00f2f4f5,hardware);
}
static L window(P hwnd,U msg,Q w,L l){
 switch(msg){
 case 1:{
  P instance=GetModuleHandleA(0);
  edit=CreateWindowExA(0x200,"EDIT","",0x50010080,0,0,0,0,hwnd,(P)103,instance,0);
  production=CreateWindowExA(0,"BUTTON","Open production portal",0x50010000,0,0,0,0,hwnd,(P)104,instance,0);
  launch=CreateWindowExA(0,"BUTTON","Open staging",0x50010000,0,0,0,0,hwnd,(P)101,instance,0);
  reader=CreateWindowExA(0,"BUTTON","Check NFC reader",0x50010000,0,0,0,0,hwnd,(P)102,instance,0);
  if(!edit||!launch||!reader||!production)return -1;
  SendMessageA(edit,0x00c5,262,0);RECT r;GetClientRect(hwnd,&r);layout(hwnd,r.right,r.bottom);return 0;}
 case 2:if(uiFont)DeleteObject(uiFont);PostQuitMessage(0);return 0;
 case 5:{RECT r;GetClientRect(hwnd,&r);layout(hwnd,r.right,r.bottom);refresh(hwnd);return 0;}
 case 0x14:return 1;
 case 0x111:if((w>>16)==0){if((w&65535)==101)openEnrollment(hwnd);else if((w&65535)==102)checkReaders(hwnd);else if((w&65535)==104)openProduction(hwnd);}return 0;
 case 0x0f:{
  PAINTSTRUCT ps;P dc=BeginPaint(hwnd,&ps);RECT r;GetClientRect(hwnd,&r);I width=r.right,height=r.bottom;
  if(width>0&&height>0){P mem=CreateCompatibleDC(dc);P bm=CreateCompatibleBitmap(dc,width,height);
  if(mem&&bm){P old=SelectObject(mem,bm);draw(mem,width,height);BitBlt(dc,0,0,width,height,mem,0,0,0xcc0020);SelectObject(mem,old);}else draw(dc,width,height);
  if(bm)DeleteObject(bm);if(mem)DeleteDC(mem);}EndPaint(hwnd,&ps);return 0;}
 case 0x100:if(w==27){DestroyWindow(hwnd);return 0;}break;
 }
 return DefWindowProcA(hwnd,msg,w,l);
}
void start(void){
 SetProcessDPIAware();I com=CoInitializeEx(0,6);P inst=GetModuleHandleA(0);WNDCLASS wc={0};wc.size=sizeof(wc);wc.style=3;wc.proc=window;wc.instance=inst;wc.cursor=LoadCursorA(0,(P)32512);wc.name="HasaniHQEnrollmentV61";
 if(!RegisterClassExA(&wc))ExitProcess(1);
 P hwnd=CreateWindowExA(0,wc.name,"Hasani Smart Attendance V6.1 - Ultimate Executive Edition",0x02cf0000,(I)0x80000000,(I)0x80000000,1280,780,0,0,inst,0);
 if(!hwnd)ExitProcess(2);ShowWindow(hwnd,3);UpdateWindow(hwnd);
 MSG msg;I status;while((status=GetMessageA(&msg,0,0,0))>0){TranslateMessage(&msg);DispatchMessageA(&msg);}if(com>=0)CoUninitialize();ExitProcess(status<0?3:0);
}
