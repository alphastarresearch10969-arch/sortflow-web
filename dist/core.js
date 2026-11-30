export const COLORS={plastic:'#5895ba',metal:'#9a89bf',paper:'#b49d61',cardboard:'#ba8b5e',glass:'#6d9e83',e_waste:'#b78382'};
export const LABELS={plastic:'Plastic',metal:'Metal',paper:'Paper',cardboard:'Cardboard',glass:'Glass',e_waste:'E-waste'};
export function initialState(){return {version:1,threshold:0.75,storages:[
 {id:'A-01',name:'Plastics',capacity:200,used:0,color:COLORS.plastic},
 {id:'A-02',name:'Metals',capacity:150,used:0,color:COLORS.metal},
 {id:'B-01',name:'Paper',capacity:200,used:0,color:COLORS.paper},
 {id:'B-02',name:'Cardboard',capacity:100,used:0,color:COLORS.cardboard},
 {id:'C-01',name:'Glass',capacity:120,used:0,color:COLORS.glass},
 {id:'C-02',name:'Electronics',capacity:50,used:0,color:COLORS.e_waste}
 ],rules:[
 {label:'plastic',storage:'A-01',review:false},{label:'metal',storage:'A-02',review:false},{label:'paper',storage:'B-01',review:false},
 {label:'cardboard',storage:'B-02',review:false},{label:'glass',storage:'C-01',review:false},{label:'e_waste',storage:'C-02',review:true}
 ],history:[],model:{mode:'browser',labels:['plastic','metal','paper','cardboard','glass','e_waste'],size:640,endpoint:''}}}
export const DEMO=[{id:'d1',label:'plastic',confidence:.98,box:[.105,.217,.172,.57]},{id:'d2',label:'metal',confidence:.96,box:[.328,.363,.132,.327]},{id:'d3',label:'cardboard',confidence:.94,box:[.525,.17,.305,.329]},{id:'d4',label:'glass',confidence:.89,box:[.704,.56,.157,.298]},{id:'d5',label:'paper',confidence:.61,box:[.398,.697,.233,.209]}];
export function routeItems(items,state){const reserved=Object.create(null);return items.map(item=>{const rule=state.rules.find(r=>r.label.toLowerCase()===item.label.toLowerCase());const storage=state.storages.find(s=>s.id===(item.overrideStorage||rule?.storage));let reason='';if(item.skipped)return {...item,storage,status:'skipped',reason:'Excluded from this batch'};if(!storage)reason='No storage rule';else if((item.confidence<state.threshold||rule?.review)&&!item.approved)reason=item.confidence<state.threshold?'Low confidence':'Review required';else if(storage.used+(reserved[storage.id]||0)>=storage.capacity)reason='Storage is full';if(!reason)reserved[storage.id]=(reserved[storage.id]||0)+1;return {...item,storage,status:reason?'review':'ready',reason};});}
export function iou(a,b){const x=Math.max(a.box[0],b.box[0]),y=Math.max(a.box[1],b.box[1]);const r=Math.min(a.box[0]+a.box[2],b.box[0]+b.box[2]),bt=Math.min(a.box[1]+a.box[3],b.box[1]+b.box[3]);const area=Math.max(0,r-x)*Math.max(0,bt-y);return area/(a.box[2]*a.box[3]+b.box[2]*b.box[3]-area||1);}
export function nms(items,threshold=.45){const out=[];for(const item of [...items].sort((a,b)=>b.confidence-a.confidence)){if(!out.some(x=>x.label===item.label&&iou(x,item)>threshold))out.push(item);if(out.length>=100)break;}return out;}
export function decodeYolo(data,dims,labels,size,width,height,scale,padX,padY){
 if(!Array.isArray(dims)||dims.length!==3||dims[0]!==1||!dims.every(n=>Number.isSafeInteger(n)&&n>0)||!data||data.length!==dims.reduce((a,b)=>a*b,1))throw new Error('Expected a complete YOLO detection output with shape [1, 4 + classes, predictions].');
 if(![size,width,height,scale].every(n=>Number.isFinite(n)&&n>0)||![padX,padY].every(Number.isFinite))throw new Error('Invalid image dimensions for detection.');
 const channels=labels.length+4;let count,at;
 if(dims[1]===channels){count=dims[2];at=(n,c)=>data[c*count+n];}
 else if(dims[2]===channels){count=dims[1];at=(n,c)=>data[n*channels+c];}
 else throw new Error(`Output shape [${dims.join(', ')}] does not match ${labels.length} class labels. Use a raw YOLOv8/YOLO11 detection export (nms=False), with labels in training order.`);
 const results=[];for(let n=0;n<count;n++){let score=0,cls=0;for(let c=4;c<channels;c++){if(at(n,c)>score){score=at(n,c);cls=c-4;}}if(!Number.isFinite(score)||score<.15||score>1)continue;const cx=at(n,0),cy=at(n,1),w=at(n,2),h=at(n,3);const x1=Math.max(0,Math.min(width,(cx-w/2-padX)/scale));const y1=Math.max(0,Math.min(height,(cy-h/2-padY)/scale));const x2=Math.max(0,Math.min(width,(cx+w/2-padX)/scale));const y2=Math.max(0,Math.min(height,(cy+h/2-padY)/scale));if(![x1,y1,x2,y2].every(Number.isFinite)||x2<=x1||y2<=y1)continue;results.push({id:`o${n}`,label:labels[cls],confidence:score,box:[x1/width,y1/height,(x2-x1)/width,(y2-y1)/height]});}return nms(results);
}
export function validateApiDetections(data){if(!Array.isArray(data?.detections)||data.detections.length>1000)throw new Error('The API must return a detections array (maximum 1,000 items).');return data.detections.map((d,i)=>{if(!d||typeof d.label!=='string'||!d.label.trim()||!Number.isFinite(d.confidence)||d.confidence<0||d.confidence>1||!Array.isArray(d.box)||d.box.length!==4||!d.box.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||d.box[2]<=0||d.box[3]<=0||d.box[0]+d.box[2]>1.001||d.box[1]+d.box[3]>1.001)throw new Error('Invalid detection. Expected a label, confidence 0–1, and a normalized [x, y, width, height] box.');return {id:`api${i}`,label:d.label.trim().slice(0,80),confidence:d.confidence,box:d.box};});}
