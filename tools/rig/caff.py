import sys, struct, os, zipfile, io
p, out = sys.argv[1], sys.argv[2]
d = open(p,'rb').read()
key = struct.unpack('>i', d[14:18])[0]
kb = key & 0xff
pos = 18
def rb(n):
    global pos
    r = bytes(b ^ kb for b in d[pos:pos+n]); pos += n; return r
def ri():
    global pos
    v = struct.unpack('>i', d[pos:pos+4])[0] ^ key; pos += 4; return v
def rl():
    global pos
    v = (struct.unpack('>Q', d[pos:pos+8])[0] ^ (key&0xffffffff)) & 0xffffffff; pos += 8; return v
def rvar():
    n=0
    for _ in range(4):
        b = rb(1)[0]
        n = (n<<7) | (b & 0x7f)
        if not b & 0x80: break
    return n
def rs():
    return rb(rvar()).decode('utf-8')
# preview
pos = 18 + 8  # reserved
rb(1); rb(1); rb(2); w=struct.unpack('>h',rb(2))[0]; 
pos = 0x36
cnt = ri()
print('key',hex(key),'files',cnt)
files=[]
for i in range(cnt):
    path = rs(); tag = rs(); start = rl(); size = ri(); obf = rb(1)[0]; comp = rb(1)[0]; rb(8)
    files.append((path,tag,start,size,obf,comp))
os.makedirs(out, exist_ok=True)
for path,tag,start,size,obf,comp in files:
    raw = d[start:start+size]
    if obf: raw = bytes(b ^ kb for b in raw)
    if comp == 16 or raw[:2]==b'PK':
        try:
            z = zipfile.ZipFile(io.BytesIO(raw)); raw = z.read(z.namelist()[0])
        except Exception as e: print('zipfail',path,e)
    fp = os.path.join(out, path.replace('/', os.sep))
    os.makedirs(os.path.dirname(fp) or out, exist_ok=True)
    open(fp,'wb').write(raw)
    if not path.endswith('.png'): print(path, tag, size, obf, comp)
