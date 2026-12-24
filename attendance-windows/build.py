from pathlib import Path
import subprocess,struct,re
root=Path(__file__).resolve().parent
def run(*args): return subprocess.check_output(args,cwd=root,text=True)
dlls={
'KERNEL32.dll':'GetModuleHandleA ExitProcess GetLocalTime',
'USER32.dll':'SetProcessDPIAware RegisterClassExA CreateWindowExA ShowWindow UpdateWindow GetMessageA TranslateMessage DispatchMessageA DefWindowProcA PostQuitMessage DestroyWindow SetTimer KillTimer InvalidateRect BeginPaint EndPaint GetClientRect LoadCursorA FillRect SetWindowTextA GetWindowTextA GetWindowTextLengthA MoveWindow SendMessageA MessageBoxA',
'GDI32.dll':'CreateSolidBrush DeleteObject CreateCompatibleDC CreateCompatibleBitmap SelectObject DeleteDC BitBlt SetStretchBltMode StretchDIBits SetBkMode SetTextColor CreateFontA TextOutA',
'SHELL32.dll':'ShellExecuteA',
'OLE32.dll':'CoInitializeEx CoUninitialize',
'WINSCARD.dll':'SCardEstablishContext SCardListReadersA SCardReleaseContext'}
# Same-section RVA placeholder fields, patched from linked PE symbols: no absolute relocations in import table.
s=['.section .idata$2,"aw"']
for j,(dll,names) in enumerate(dlls.items()):
 s += [f'desc_{j}: .long 0,0,0,0,0']
s+=['.section .idata$4,"aw"']
for j,(dll,names) in enumerate(dlls.items()):
 s += [f'ilt_{j}:']+[f'ilt_{n}: .quad 0' for n in names.split()]+['.quad 0']
s+=['.section .idata$5,"aw"']
for j,(dll,names) in enumerate(dlls.items()):
 s += [f'iat_{j}:']+[f'iat_{n}: .quad 0' for n in names.split()]+['.quad 0']
s+=['.section .idata$6,"aw"']
for j,(dll,names) in enumerate(dlls.items()):
 s += [f'dll_{j}: .asciz "{dll}"']
 for n in names.split():s+=['.balign 2',f'hint_{n}: .short 0',f'.asciz "{n}"']
s+=['.text']
for dll,names in dlls.items():
 for n in names.split():s += [f'.global {n}',f'{n}: jmp *iat_{n}(%rip)']
s+=['.section .rodata,"a"','.balign 16','.global welcome_img','welcome_img: .incbin "welcome.bgrx"','.global preview_img','preview_img = welcome_img']
(root/'imports.s').write_text('\n'.join(s)+'\n')
run('gcc','-c','-Os','-mabi=ms','-mno-red-zone','-fpie','-ffreestanding','-fno-builtin','-fno-stack-protector','-fno-asynchronous-unwind-tables','-fno-ident','-o','terminal.o','terminal.c')
run('as','--64','-o','imports.o','imports.s')
exe='Hasani-HQ-Enrollment-V5.1-Windows.exe'
run('ld','-m','i386pep','--subsystem','windows','--major-os-version','6','--minor-os-version','0','--major-subsystem-version','6','--minor-subsystem-version','0','--image-base','0x140000000','-e','start','-o',exe,'terminal.o','imports.o')
syms={}
for l in run('nm','-n',exe).splitlines():
 a=l.split()
 if len(a)==3 and re.fullmatch('[0-9a-fA-F]+',a[0]):syms[a[2]]=int(a[0],16)
p=root/exe;b=bytearray(p.read_bytes());pe=struct.unpack_from('<I',b,0x3c)[0];opt=pe+24;ib=struct.unpack_from('<Q',b,opt+24)[0];n=struct.unpack_from('<H',b,pe+6)[0];sz=struct.unpack_from('<H',b,pe+20)[0]
sections=[]
for i in range(n):
 pos=opt+sz+40*i;name=bytes(b[pos:pos+8]).rstrip(b'\0');vs,va,raw,off=struct.unpack_from('<IIII',b,pos+8);sections.append((name,va,raw,off))
 if name==b".idata":
  flags=struct.unpack_from("<I",b,pos+36)[0];struct.pack_into("<I",b,pos+36,flags|0x80000000)
def rva(x):return syms[x]-ib
def offset(x):
 r=rva(x)
 for name,va,raw,off in sections:
  if va<=r<va+raw:return off+r-va
 raise ValueError(x)
for j,(dll,names) in enumerate(dlls.items()):
 struct.pack_into('<IIIII',b,offset(f'desc_{j}'),rva(f'ilt_{j}'),0,0,rva(f'dll_{j}'),rva(f'iat_{j}'))
 for name in names.split():
  for pref in ['ilt_','iat_']:struct.pack_into('<Q',b,offset(pref+name),rva('hint_'+name))
# An executable's checksum is optional. Zero after modifying import fields.
struct.pack_into('<I',b,opt+64,0)
p.write_bytes(b)
print(run('objdump','-p',exe))
