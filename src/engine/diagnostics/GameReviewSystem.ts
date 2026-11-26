import type { Object3D } from 'three';
import type { GameContext } from '../GameTypes';
import { traverse } from '../component/transform';
import { ourPlayerQuery } from '../player/Player';
import { AvatarRef } from '../player/components';
import { AnimationComponent, BoneComponent } from '../animation/animation.game';
import { RemoteNode } from '../resource/RemoteResources';
import { tryGetRemoteResource } from '../resource/resource.game';
import { appReviewEnabled, CLIPS, recordAppGame } from './AppReviewProbe';
let avatarId=0;
let bone:Object3D|undefined;
export function recordGameReview(ctx:GameContext) {
  if(!appReviewEnabled())return;
  const playerId=ourPlayerQuery(ctx.world)[0];
  const player=playerId===undefined?undefined:tryGetRemoteResource<RemoteNode>(ctx,playerId);
  const avatar=player ? AvatarRef.eid[player.eid] : 0;
  const animation=AnimationComponent.get(avatar);
  if(avatar!==avatarId || (!bone && animation)){
    avatarId=avatar;
    bone=undefined;
    const root=animation?tryGetRemoteResource<RemoteNode>(ctx,avatar):undefined;
    if(root)traverse(root,node=>{if(node.name==='mixamorig:LeftUpLeg')bone=BoneComponent.get(node.eid);});
  }
  let clip=0,weight=0;
  if(animation)for(let i=0;i<animation.actions.length;i++){
    const action=animation.actions[i],effective=action.enabled?action.getEffectiveWeight():0;
    if(effective>weight){weight=effective;clip=Math.max(0,CLIPS.indexOf(action.getClip().name));}
  }
  recordAppGame(ctx.elapsed,ctx.tick,!!player,player?.position[0]??0,player?.position[1]??0,player?.position[2]??0,
    animation?.mixer.time??0,clip,weight,bone?.quaternion.x??0,bone?.quaternion.y??0,bone?.quaternion.z??0,bone?.quaternion.w??0);
}
