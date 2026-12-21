// Bake just the selected character into a local review copy of the built game.
// The shipping index.html and its normal network loader stay unchanged.
const fs=require('node:fs'), path=require('node:path');
const id=process.argv[2] || 'seorin';
if(!/^[a-z0-9_-]+$/i.test(id))throw Error('잘못된 프로필 이름');
const profile=require('../src/characters/'+id+'.json');
const root=path.resolve('public');
function read(file) {
  const full=path.resolve(root,file);
  if(!full.startsWith(root+path.sep))throw Error(file);
  return fs.readFileSync(full);
}
const types={png:'image/png',webp:'image/webp',json:'application/json',moc3:'application/octet-stream'};
function encode(file) {
  const mime=types[path.extname(file).slice(1)] || 'application/octet-stream';
  return 'data:'+mime+';base64,'+read(file).toString('base64');
}
const settings=JSON.parse(read(profile.model));
const refs=settings.FileReferences;
const fromModel=file=>encode(path.join(path.dirname(profile.model),file));
for(const key of ['Moc','Pose','Physics','UserData','DisplayInfo']) if(refs[key]) refs[key]=fromModel(refs[key]);
refs.Textures=(profile.textures||refs.Textures).map(fromModel);
delete profile.textures;
for(const group of [...Object.values(refs.Motions||{}),refs.Expressions||[]]){
  for(const m of group) {
    m.File=fromModel(m.File);
    if(m.Sound)m.Sound=fromModel(m.Sound);
  }
}
if(profile.nose) for(const side of ['left','right'])profile.nose[side].file=encode(profile.nose[side].file);
const data=JSON.stringify({profile,settings}).replaceAll('<','\\u003c');
const html=fs.readFileSync('dist/index.html','utf8');
const tag='<script type="application/json" id="portrait-pack">'+data+'</script>';
fs.writeFileSync('dist/'+id+'-preview.html',html.replace('<head>',()=>'<head>'+tag));
