import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.decoder.Decoder;
import java.io.BufferedReader;
import java.io.InputStreamReader;
public final class QrMatrixTest {
 public static void main(String[] args)throws Exception{
  BufferedReader r=new BufferedReader(new InputStreamReader(System.in));String expected=r.readLine();BitMatrix m=new BitMatrix(33);
  for(int y=0;y<33;y++){String row=r.readLine();if(row==null||row.length()!=33)throw new AssertionError("QR dimension");for(int x=0;x<33;x++)if(row.charAt(x)=='1')m.set(x,y);}
  String found=new Decoder().decode(m).getText();if(!expected.equals(found))throw new AssertionError("QR round trip mismatch");System.out.println("HQ QR card round trip passed");
 }
}
