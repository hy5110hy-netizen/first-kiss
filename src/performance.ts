// The expressive targets and timing from the original main branch.
// Every actor receives the same intent. Each renderer handles its own range.
export type Expression = 'LOOK' | 'SHY' | 'AWAY' | 'CLOSED';
export type Channels = Record<string, number>;
export const restPose = {
  ParamAngleX: 0, ParamAngleY: 0, ParamAngleZ: 0, ParamEyeBallX: 0, ParamEyeBallY: 0,
  ParamEyeOpen: 1, ParamEyeSmile: 0, ParamTere: 0, ParamMouthForm: .42,
  ParamBrowY: .25, ParamBrowAngle: .2, ParamBrowForm: .3,
  ParamBodyAngleX: 0, ParamBodyAngleZ: 0, ParamTear: 0, speech: 0, lean: 0, roll: 0,
};

export function target(t: Channels, state: Expression, side: number, time: number,
                       d: number, mood: number, glance: boolean, title: boolean) {
  // Head, gaze, expression, eyebrows and shoulders. Keep the title facing forward.
  const s = title ? 0 : side;
  const values = state === 'SHY'
    ? [s*20,-14,-s*9, s*.7,-.8, .72,.35+mood*.3, .35+mood*.4, .3,.4,.4, s*3,-s*2, s*.035]
    : state === 'AWAY'
    ? [s*30,-6,s*15, s,-.15, .85,0, -.7, -.2,-.6,-.9, s*8,s*3, s*.07]
    : state === 'CLOSED'
    ? [-2,6,-9, 0,0, 0,.2, .05, .3,.5,.5, 0,-2, -.05]
    : [s*2+Math.sin(time*.6)*2,1+Math.sin(time*.45)*1.5,-s*2,
       Math.sin(time*.9)*.04,glance?-.55:.02, 1-d*.12,mood*.35,
       .15+mood*.65, .25,.2,.3, 0,-s, 0];
  [t.ParamAngleX,t.ParamAngleY,t.ParamAngleZ,t.ParamEyeBallX,t.ParamEyeBallY,
   t.ParamEyeOpen,t.ParamEyeSmile,t.ParamMouthForm,t.ParamBrowY,t.ParamBrowAngle,
   t.ParamBrowForm,t.ParamBodyAngleX,t.ParamBodyAngleZ,t.roll] = values;
  t.ParamTear = 0;
}

export function follow(p: Channels, t: Channels, dt: number, turning: boolean, cue: boolean) {
  for (const k in restPose) {
    const rate = k.startsWith('ParamEyeBall') ? 9
      : k === 'ParamEyeOpen' ? 5
      : k === 'ParamAngleZ' && cue ? 9
      : k.startsWith('ParamAngle') || k.startsWith('ParamBody') ? (turning ? 6 : 3.2)
      : k === 'speech' ? 12 : 4;
    p[k] += (t[k] - p[k]) * -Math.expm1(-dt * rate);
  }
}

export function playPose(p: Channels, time: number, breath: number, blink: number,
                         opening: number, out: Channels) {
  const eye = Math.max(0, Math.min(1,p.ParamEyeOpen)) * Math.min(1,Math.abs(blink-.08)/.08);
  out.ParamAngleX = p.ParamAngleX;
  out.ParamAngleY = p.ParamAngleY + Math.sin(breath)*.8;
  out.ParamAngleZ = p.ParamAngleZ;
  out.ParamEyeBallX = p.ParamEyeBallX;
  out.ParamEyeBallY = p.ParamEyeBallY;
  out.ParamTere = p.ParamTere;
  out.ParamTear = p.ParamTear;
  out.ParamMouthForm = Math.max(-1,Math.min(1,p.ParamMouthForm));
  out.ParamMouthOpenY = Math.max(0,Math.min(1,opening));
  for (const side of ['L','R']) {
    out['ParamEye'+side+'Open'] = eye;
    out['ParamEye'+side+'Smile'] = p.ParamEyeSmile;
    out['ParamBrow'+side+'Y'] = p.ParamBrowY;
    out['ParamBrow'+side+'Angle'] = p.ParamBrowAngle;
    out['ParamBrow'+side+'Form'] = Math.max(-1,Math.min(1,p.ParamBrowForm));
  }
  out.ParamBodyAngleX = p.ParamBodyAngleX + Math.sin(time*.5)*1.2;
  out.ParamBodyAngleZ = p.ParamBodyAngleZ;
  out.ParamBreath = .5+.5*Math.sin(breath);
  return out;
}
