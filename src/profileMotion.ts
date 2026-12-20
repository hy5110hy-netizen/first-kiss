import type { Portrait } from './portrait';
import type { Pose } from './character';

export function mapPose(profile:Portrait, p:Pose, out: Record<string,number>) {
  const g=profile.gain??{};
  for (const id in p) out[id]=p[id];
  out.ParamAngleX=(p.ParamAngleX||0)*(g.yaw??1);
  out.ParamAngleY=(p.ParamAngleY||0)*(p.ParamAngleY>0?(g.up??1):(g.down??1));
  out.ParamAngleZ=(p.ParamAngleZ||0)*(g.roll??1)+(p.ParamBodyAngleZ||0)*(g.counterRoll??0);
  out.ParamBodyAngleX=(p.ParamBodyAngleX||0)*(g.bodyX??1);
  out.ParamBodyAngleZ=(p.ParamBodyAngleZ||0)*(g.bodyZ??1);
  out.ParamTere=(p.ParamTere||0)*(g.blush??1);
  if(profile.eyes) {
    // Cubism supplies the posed sockets. Gaze and lid curvature are projected once in portraitMesh.
    out.ParamEyeBallX=out.ParamEyeBallY=0;
    out.ParamEyeLSmile=out.ParamEyeRSmile=0;
  }
  return out;
}
