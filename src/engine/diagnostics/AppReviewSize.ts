// Startup/resize only. Normal application sizing is unchanged without an enabled review.
export function appReviewSize(width:number,height:number,enabled:boolean,search:string) {
  const params=new URLSearchParams(search),w=params.get('reviewWidth'),h=params.get('reviewHeight');
  if(!enabled || (w===null&&h===null))return {width,height};
  const fixedWidth=Number(w),fixedHeight=Number(h);
  if(w===null||h===null||!Number.isInteger(fixedWidth)||!Number.isInteger(fixedHeight)||fixedWidth<1||fixedHeight<1||fixedWidth>4096||fixedHeight>4096)throw new Error('Use reviewWidth/reviewHeight as integers 1..4096');
  return {width:fixedWidth,height:fixedHeight};
}
