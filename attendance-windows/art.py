from PIL import Image,ImageDraw,ImageFont,ImageFilter
import base64,io,os
from pathlib import Path
root=Path(__file__).resolve().parent
W,H=1280,720
fontdir=Path(os.environ.get('HASANI_FONT_DIR','/usr/share/fonts/truetype/artifacts/inter'))
def font(size,bold=False):
 p=fontdir/('Inter_700Bold.ttf' if bold else 'Inter_400Regular.ttf')
 if not p.exists(): p=Path('/usr/share/fonts/truetype/dejavu')/('DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')
 return ImageFont.truetype(str(p),size)
gold='#edcb87'; white='#f5f4ef'; muted='#b9c3d1'
logo=Image.open(io.BytesIO(base64.b64decode((root.parent/'attendance-terminal/hasani_books_logo.webp.b64').read_bytes()))).convert('RGB')
logo.thumbnail((220,48),Image.Resampling.LANCZOS)
bg=Image.open(root.parent/'attendance-terminal/res/drawable-nodpi/royal_gold_background.webp').convert('RGB').resize((W,H),Image.Resampling.LANCZOS)
def text(d,xy,s,sz,color=white,bold=False,anchor=None): d.text(xy,s,font=font(sz,bold),fill=color,anchor=anchor)
def frame(img,box,r=24,top=(44,51,63),bottom=(15,23,37),border='#ad874b'):
 x0,y0,x1,y1=box; w=x1-x0+1;h=y1-y0+1
 shadow=Image.new('RGBA',img.size); sd=ImageDraw.Draw(shadow);sd.rounded_rectangle((x0+3,y0+8,x1+3,y1+8),r,fill=(0,0,0,210));img.paste(shadow,(0,0),shadow.filter(ImageFilter.GaussianBlur(10)))
 tile=Image.new('RGB',(w,h));td=ImageDraw.Draw(tile)
 for y in range(h):
  a=y/(h-1);td.line((0,y,w,y),fill=tuple(round(t*(1-a)+b*a) for t,b in zip(top,bottom)))
 mask=Image.new('L',(w,h));ImageDraw.Draw(mask).rounded_rectangle((0,0,w-1,h-1),r,fill=255)
 img.paste(tile,(x0,y0),mask); ImageDraw.Draw(img).rounded_rectangle(box,r,outline=border,width=2)
def common():
 im=bg.copy();d=ImageDraw.Draw(im);d.rounded_rectangle((69,51,321,113),radius=10, fill='#ffffff')
 im.paste(logo,(69+(252-logo.width)//2,51+(62-logo.height)//2))
 d=ImageDraw.Draw(im);text(d,(1210,58),'SMART ATTENDANCE',16,gold,True,'ra');text(d,(1210,86),'V6.1  |  ULTIMATE EXECUTIVE EDITION',13,muted,False,'ra')
 d.line((70,133,1210,133),fill='#73613d',width=1)
 return im

im=common();d=ImageDraw.Draw(im)
text(d,(70,164),'Employee registration studio',34,white,True)
text(d,(70,214),'Access official Hasani enrollment or your isolated staging console.',17,muted)
frame(im,(70,263,1210,455),20);d=ImageDraw.Draw(im)
text(d,(96,284),'STAGING SERVER',16,gold,True)
text(d,(96,315),'Enter the isolated staging HTTPS origin. Do not use your production server.',15,muted)
# Real native input and buttons occupy y=348..414.
for x,title,desc in [(70,'PIN','Enrollment & lockout'),(361,'NFC + PIN','Card association'),(652,'FINGERPRINT','Dual-thumb SDK pending'),(943,'FACE','Matching SDK pending')]:
 frame(im,(x,476,x+267,583),16);d=ImageDraw.Draw(im)
 text(d,(x+20,497),title,17,gold,True);text(d,(x+20,538),desc,14,white)
text(d,(70,630),'No passwords, card UIDs or biometric templates are stored by this companion.',14,muted)
text(d,(1210,665),'ULTIMATE EXECUTIVE  /  SECURE BROWSER',13,gold,True,'ra')
im.save(root/'welcome.png')
(root/'welcome.bgrx').write_bytes(im.tobytes('raw','BGRX'))
