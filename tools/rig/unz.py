import zlib,struct,sys
r=open(sys.argv[1],'rb').read()
n,e=struct.unpack('<HH',r[26:30])
x=zlib.decompressobj(-15).decompress(r[30+n+e:])
open(sys.argv[2],'wb').write(x); print(len(x))
