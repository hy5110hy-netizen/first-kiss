# usage: pack.py original.cmo3 new_main.xml out.cmo3
import sys, struct, zlib
src, xmlp, outp = sys.argv[1:4]
d = open(src,'rb').read()
key = struct.unpack('>i', d[14:18])[0]; kb = key & 0xff; k32 = key & 0xffffffff
pos = 0x36
def rb(n):
    global pos; r = bytes(b ^ kb for b in d[pos:pos+n]); pos += n; return r
def rvar():
    n=0
    for _ in range(4):
        b=rb(1)[0]; n=(n<<7)|(b&0x7f)
        if not b&0x80: break
    return n
cnt = struct.unpack('>i', d[pos:pos+4])[0] ^ key; pos += 4
ent=[]
for i in range(cnt):
    path=rb(rvar()).decode(); tag=rb(rvar()).decode()
    so=pos; start=(struct.unpack('>Q',d[pos:pos+8])[0]^k32)&0xffffffff; pos+=8
    zo=pos; size=struct.unpack('>i',d[pos:pos+4])[0]^key; pos+=4
    pos+=1+1+8
    ent.append((path,start,size,so,zo))
path,start,size,so,zo = ent[-1]
assert path=='main.xml' and start+size+2==len(d)
xml = open(xmlp,'rb').read()
c = zlib.compressobj(9, zlib.DEFLATED, -15); comp = c.compress(xml)+c.flush()
crc = zlib.crc32(xml) & 0xffffffff
name=b'contents'
lh = struct.pack('<IHHHHHIIIHH',0x04034b50,20,0x0808,8,0x1505,0x5d94,0,0,0,len(name),0)+name
dd = struct.pack('<IIII',0x08074b50,crc,len(comp),len(xml))
z = lh+comp+dd
out = bytearray(d[:start]) + bytes(b^kb for b in z) + d[start+size:]
out[zo:zo+4] = struct.pack('>i', len(z) ^ key)
open(outp,'wb').write(out); print('ok', len(z))
