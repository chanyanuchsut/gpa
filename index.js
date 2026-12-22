'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const uid=()=>'r'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

const GP={A:4,'B+':3.5,B:3,'C+':2.5,C:2,'D+':1.5,D:1,F:0};
const PASS=/^(A|B\+|B|C\+|C|D\+|D|F|S|P)$/;
const HEAD=['ปี 1 / ต้น','ปี 1 / ปลาย','ปี 2 / ต้น','ปี 2 / ปลาย','ปี 3 / ต้น','ปี 3 / ปลาย','ปี 4 / ต้น','ปี 4 / ปลาย',''];

const colOf=(y,t)=>t==='ต้น'?(y-1)*2:t==='ปลาย'?(y-1)*2+1:(y<4?y*2:8);
// ลำดับเวลาจริงของเทอม (ฤดูร้อนอยู่หลังเทอมปลายของปีนั้น และก่อนเทอมต้นของปีถัดไป)
const ordOf=(y,t)=>(y-1)*3+(t==='ต้น'?0:t==='ปลาย'?1:2);
const KEY='ge-check-v3';
const ALLG=SECS.flatMap(s=>s.subs);
const lbl=id=>{const g=ALLG.find(g=>g.id===id);return g?g.l:id};
let rows=[];

//ใบหน่วยกิต
function parse(text){
  const toks=text.split(/[\t\r\n]+/).map(s=>s.trim()).filter(Boolean);
  const out=[];let r=null;const flush=()=>{if(r&&r.code)out.push(r);r=null};
  for(const t of toks){
    let m;
    if(/^\d{8,9}(-\d+)?$/.test(t)){
      const c=t.replace(/-\d+$/,'');
      if(!r)r={code:c};
      else if(!r.alt&&r.cr==null&&!r.th)r.alt=c;
      else{flush();r={code:c};}
    }else if(!r)continue;
    else if((m=t.match(/^(\d+(?:\.\d+)?)\s*หน่วยกิต/)))r.cr=parseFloat(m[1]);
    else if(/^(A|B\+|B|C\+|C|D\+|D|F|S|U|P|W|I)$/i.test(t)){r.grade=t.toUpperCase();flush();}
    else if(/[\u0E00-\u0E7F]/.test(t)){if(!r.th)r.th=t;}
    else if(/[A-Za-z]/.test(t)){if(!r.en)r.en=t;}
  }
  flush();return out;
}
//เช็ควิชากับจต
function parseLines(text){
  const out=[];
  text.split(/\r?\n/).forEach(line=>{
    const codes=line.match(/\d{8,9}(?:-\d+)?/g);if(!codes)return;
    let rest=line.replace(/\d{8,9}(?:-\d+)?/g,' ');
    const g=[...rest.matchAll(/(?:^|[\s|,;])(A|B\+|B|C\+|C|D\+|D|F|S|U|P|W|I)(?=$|[\s|,;])/gi)].pop();
    let grade='';if(g){grade=g[1].toUpperCase();rest=rest.slice(0,g.index)+' '+rest.slice(g.index+g[0].length)}
    let cr=null,m=rest.match(/(\d+(?:\.\d+)?)\s*(?:หน่วยกิต|น\.ก\.|credits?)/i);
    if(m){cr=parseFloat(m[1]);rest=rest.replace(m[0],' ')}
    else{const ns=[...rest.matchAll(/(?<![\w.])(\d(?:\.\d{1,2})?)(?![\w.])/g)];if(ns.length){const n=ns[ns.length-1];cr=parseFloat(n[1]);rest=rest.slice(0,n.index)+' '+rest.slice(n.index+n[0].length)}}
    rest=rest.replace(/[|;]/g,' ').replace(/\s+/g,' ').trim();
    const th=(rest.match(/[\u0E00-\u0E7F][^A-Za-z]*/)||[''])[0].trim();
    const en=(rest.match(/[A-Za-z][A-Za-z\s\-&,.'()]*/)||[''])[0].trim();
    out.push({code:codes[0].replace(/-\d+$/,''),alt:codes[1]?codes[1].replace(/-\d+$/,''):undefined,cr,th,en,grade});
  });
  return out;
}
const complete=p=>p.code&&p.cr!=null&&p.th&&p.grade;
//หารหัสไม่เจอ
const UNG=new Set(ALLG.filter(g=>g.id==='oth'||/ยังไม่จัด|ไม่จัดกลุ่ม|หาหมวดไม่เจอ|ไม่พบหมวด/.test(g.l)).map(g=>g.id));
const isNF=r=>!ALLG.some(g=>g.id===r.group)||UNG.has(r.group);
function findGroup(p){try{const g=lookup(p);if(ALLG.some(x=>x.id===g))return g}catch(e){}return UNG.size?[...UNG][0]:'free'}
const safeGrp=c=>{try{return grpOf(c)}catch(e){return null}};
function msg(t,err){const m=$('msg');m.textContent=t;m.className=err?'err':''}

function check(){
  if(/^\s*MYKU:/.test($('paste').value)){mykuFromText($('paste').value);return}   // โค้ดที่ copy มาจาก bookmarklet MyKU
  let found=parse($('paste').value);
  if(found.some(p=>!complete(p))){const alt=parseLines($('paste').value);if(alt.length&&alt.every(complete))found=alt}
  if(!found.length){msg('ขาดรหัสวิชา',1);return}
  
  const bad=found.filter(p=>!p.code||p.cr==null||!p.th||!p.grade);
  if(bad.length){
    msg('ข้อมูลวิชา '+bad.map(p=>(p.code||'?')+' (ขาด'+
      [p.cr==null&&'หน่วยกิต',!p.th&&'ชื่อวิชา',!p.grade&&'เกรด'].filter(Boolean).join(', ')+')').join(' / '),1);
    return;
  }
  const year=+$('year').value,term=$('term').value;
  reportAdd(addItems(found.map(p=>Object.assign({},p,{year,term}))));
  $('paste').value='';refresh();
}
// เพิ่มรายวิชา (แต่ละตัวมี year/term ของตัวเอง) ใช้ทั้งตอนวางเองและตอนดึงจาก MyKU
function addItems(found){
  let add=0;const dupList=[],nfList=[],badYear=[],replaced=[],batch=new Set();
  found=found.slice().sort((a,b)=>ordOf(a.year,a.term)-ordOf(b.year,b.term));   // เรียงตามเวลา ตัวที่เรียนซ้ำทีหลังจะได้แทนตัวเก่า
  const skipP=[];
  found.forEach(p=>{
    if(p.grade==='P'){skipP.push(p.code);return}   // เกรด P ไม่เอามาใส่
    const year=p.year,term=p.term;
    //วิชาซ้ำ
    const same=r=>r.code===p.code||(p.alt&&r.code===p.alt)||(r.alt&&r.alt===p.code);
    const olds=rows.filter(same);
    let inherit=null;
    if(olds.length){
      if(olds.some(r=>PASS.test(r.grade))){dupList.push(p.code);return}   // ผ่านแล้ว ไม่ให้เพิ่มซ้ำ
      // ของเดิมยังไม่ผ่าน (F/W/U/I) = เรียนซ้ำ: ต้องเป็นเทอมหลังตัวเดิมถึงจะแทนที่ได้
      const latest=Math.max(...olds.map(r=>ordOf(r.year,r.term))),now=ordOf(year,term);
      if(now===latest){dupList.push(p.code);return}
      if(now<latest){badYear.push(p.code);return}
      inherit=olds[olds.length-1];
      rows=rows.filter(r=>!olds.includes(r));   // ลบตัวเดิมทิ้ง แล้วใส่ตัวใหม่แทน
      const inBatch=olds.filter(r=>batch.has(r.id)).length;   // ตัวเดิมที่เพิ่งเพิ่มในรอบนี้ (เช่น F ที่ดึงมาจาก MyKU พร้อมกัน) ไม่นับซ้ำ
      add-=inBatch;if(olds.length>inBatch)replaced.push(p.code);
    }
    let g=findGroup(p);
    if(inherit&&!isNF({group:inherit.group}))g=inherit.group;   // คงหมวดที่เลือกไว้เดิม
    const id=uid();batch.add(id);
    rows.push({id,code:p.code,alt:p.alt||'',cr:p.cr,th:p.th,en:p.en||'',grade:p.grade,year,term,group:g});
    add++;if(isNF({group:g})&&!nfList.includes(p.code))nfList.push(p.code);
  });
  return {add,dupList,nfList,badYear,replaced,skipP};
}
function reportAdd({add,dupList,nfList,badYear,replaced,skipP},pre){
  msg((pre||'')+(add?'เพิ่ม '+add+' วิชา':'ไม่ได้เพิ่มวิชา')+(replaced.length?' (แทนที่ตัวเดิม '+replaced.join(', ')+')':'')+(dupList.length?' '+dupList.join(', ')+' วิชาซ้ำ':'')+(badYear.length?' | ปีการศึกษา วิชา '+badYear.join(', ')+' ไม่ถูกต้อง':'')+(nfList.length?' | หาหมวดไม่เจอเช็คหมวดเอง '+nfList.length+' รายการ: '+nfList.join(', ')+' หาเจอแล้วเลือกหมวดเอง':'')+(skipP.length?' | ข้ามวิชาเกรด P '+skipP.length+' วิชา: '+skipP.join(', '):''),(nfList.length||dupList.length||badYear.length)?1:0);
}
function upd(id,k,v){const r=rows.find(x=>x.id===id);if(r){r[k]=(k==='year')?+v:v;refresh()}}
function del(id){rows=rows.filter(x=>x.id!==id);refresh()}

//เติมในเสรี
function alloc(){
  const used={},eff={},over={},strad={};
  const addOver=(g,x)=>{
    let toGx=0;
    if(GEG.has(g)){toGx=Math.min(x,Math.max(0,(MAX.gx||0)-(used.gx||0)));used.gx=(used.gx||0)+toGx}
    const toFree=x-toGx;used.free=(used.free||0)+toFree;
    const o=over[g]||(over[g]={x:0,toGx:0,toFree:0});o.x+=x;o.toGx+=toGx;o.toFree+=toFree;
  };
  //วิชาบังคับ
  const rk=r=>/^01175|^01999111$/.test(r.code)||/^01175|^01999111$/.test(r.alt||'')?0:1;
  [...rows].sort((a,b)=>rk(a)-rk(b)||colOf(a.year,a.term)-colOf(b.year,b.term)).forEach(r=>{
    let g=r.group;const c=r.cr||0;
    if(PASS.test(r.grade)){
      const l=MAX[g];
      if(l==null)used[g]=(used[g]||0)+c;
      else{
        const u=used[g]||0;
        if(u>=l){ // หมวดเต็ม เติมศึกษาทั่วไปเพิ่มเติมให้เต็มก่อน ส่วนที่เกินค่อยไปเลือกเสรี
          const space=GEG.has(g)?Math.max(0,(MAX.gx||0)-(used.gx||0)):0;
          if(space>0){
            const toGx=Math.min(c,space),x=c-toGx;
            used.gx=(used.gx||0)+toGx;g='gx';
            if(x>0){used.free=(used.free||0)+x;strad[r.id]=x;const o=over.gx||(over.gx={x:0,toGx:0,toFree:0});o.x+=x;o.toFree+=x}
          }else{used.free=(used.free||0)+c;g='free'}
        }else if(u+c>l){ 
          used[g]=l;strad[r.id]=u+c-l;addOver(g,u+c-l);
        }else used[g]=u+c;
      }
    }
    eff[r.id]=g;
  });
  return {eff,used,over,strad};
}
const overText=o=>'เกินมา '+o.x+' หน่วยกิต'+[o.toGx&&('ย้ายไปศึกษาทั่วไป'),o.toFree&&('ย้ายไปเลือกเสรี ')].filter(Boolean).join(', ');

//เพิ่มแล้ว
const gopts=cur=>ALLG.map(g=>`<option value="${g.id}"${g.id===cur?' selected':''}>${esc(g.l)}</option>`).join('');
const sopts=(arr,cur)=>arr.map(v=>`<option${v==cur?' selected':''}>${v}</option>`).join('');
let doneOpen=false;  
function renderList(){
  const {eff,used,over,strad}=alloc();
  $('prog').innerHTML=Object.keys(MAX).map(k=>`<span class="chip${(used[k]||0)>=MAX[k]?' full':''}">${esc(lbl(k))} ${used[k]||0}/${MAX[k]}</span>`).join('')
    +`<span class="chip${(used.free||0)>=FREE_MIN?' full':''}">เลือกเสรี ${used.free||0}/${FREE_MIN}</span>`;
  // วิชารอแก้ไข (หาหมวดไม่เจอ) ขึ้นบนสุด เลือกหมวดแล้วจะย้ายลงไปกลุ่มล่างเอง
  const nf=rows.filter(isNF),ok=rows.filter(r=>!isNF(r));
  const it=r=>`<div class="item${isNF(r)?' nf':''}"><div class="i-main"><b>${esc(r.code)}</b>${r.alt?' <span class="mute">('+esc(r.alt)+')</span>':''} ${esc(r.th)}<div class="mute">${esc(r.en)} | ${r.cr==null?'-':r.cr} หน่วยกิต | เกรด ${esc(r.grade||'-')}</div>${isNF(r)?'<div style="color:#c0392b">หาไม่เจอ เลือกหมวดเอง ถ้าขยันจะเพิ่มให้</div>':''}${strad[r.id]&&over[eff[r.id]]&&eff[r.id]===r.group?'<div style="color:var(--ok)">'+overText(over[eff[r.id]])+'</div>':''}${eff[r.id]!==r.group?'<div style="color:var(--ok)">เกินกำหนดของกลุ่ม ย้ายไปอยู่'+(eff[r.id]==='gx'?'ศึกษาทั่วไป':'วิชาเลือกเสรี')+'</div>':''}</div>

  <div class="i-ctl"><select aria-label="กลุ่ม" onchange="upd('${r.id}','group',this.value)">${gopts(r.group)}</select>

  <select aria-label="ปี" onchange="upd('${r.id}','year',this.value)">${sopts([1,2,3,4],r.year)}</select>

  <select aria-label="เทอม" onchange="upd('${r.id}','term',this.value)">${sopts(['ต้น','ปลาย','ฤดูร้อน'],r.term)}</select>

  <button class="loc" onclick="locate('${r.id}')">ดูในเอกสาร</button>
  <button class="del" onclick="del('${r.id}')">ลบ</button></div></div>`;
  $('list').innerHTML=rows.length?
    (nf.length?`<div class="sec bad">วิชารอแก้ไข ${nf.length} วิชา <span class="sub">หารหัสไม่เจอ ไปเช็คเอาเองเด้อ กรอกผิดป่าว เลือกหมวดแล้วจะย้ายลงไปเอง</span></div>`+nf.map(it).join(''):'')
    +(ok.length?`<details class="done"${doneOpen?' open':''} ontoggle="doneOpen=this.open"><summary class="sec"><span>จัดหมวดแล้ว ${ok.length} วิชา</span><span class="tg"><b class="t-show">แสดง</b><b class="t-hide">ซ่อน</b><i class="tri"></i></span></summary>${ok.map(it).join('')}</details>`:'')
    :'<p class="mute">ยังไม่มีรายวิชา วางข้อมูลด้านบนแล้วกด ตรวจ</p>';
}

const S=3,PW=595.32,PH=841.92;
const FONT="'Sarabun','Leelawadee UI','Tahoma',sans-serif";
const CODE_END=[79.1,86.18,86.18];         
const X0=15.24,NAME_END=277.6;
const CX=[305.0,331.77,358.42,385.17,411.82,438.57,465.25,492.0,518.65,545.73,572.76]; // ขอบคอลัมน์ ภาค 9 ช่อง + ระดับคะแนน
const RH=16.32,FREE_EXTRA_MAX=12,SIG_END=612; // ความสูงแถว / จำนวนแถวเลือกเสรีที่ต่อเพิ่มได้ / ขอบล่างของลายเซ็นเดิม (pt)
const ys=a=>a.slice(1).map((v,i)=>[a[i],v]);
const pre=(codes,a)=>codes.map((c,i)=>({y:[a[i],a[i+1]],key:c}));

const CXG={
  well:[304.97,331.63,358.27,385.03,411.67,438.31,464.98,491.62,518.26,545.26,572.28],
  ent:[305.21,332.11,358.87,385.75,412.63,439.52,466.3,493.18,520.06,547.06,574.08],
  lang:[305.09,331.75,358.51,385.15,411.91,438.55,465.34,491.98,518.74,545.74,572.76],
  cit:[304.85,331.39,357.91,384.43,410.83,437.35,463.9,490.42,516.94,543.46,570.0],
  aes:[304.97,331.75,358.39,385.15,411.79,438.55,465.22,491.98,518.62,545.62,572.64],
  core:[305.21,331.87,358.63,385.27,412.03,438.67,465.46,492.1,518.86,545.86,573.0],
  req:[304.97,331.75,358.39,385.15,411.79,438.55,465.22,491.98,518.62,545.74,572.76],
  maj:[304.61,331.63,358.63,385.63,412.63,439.64,466.78,493.78,520.78,547.06,573.24],
  free:[304.85,331.99,359.23,386.47,413.71,440.86,468.1,495.34,522.58,547.06,571.44]
};
const LAYOUT={
  well:{pg:0,pre:[{y:[215.42,232.22],pfx:'01175'}],slots:ys([264.38,280.73,297.05])},
  ent:{pg:0,slots:ys([329.21,345.53,361.85,378.17,394.49,410.81])},
  th:{pg:0,slots:ys([459.29,475.63,491.95,508.27,524.59])},
  fl:{pg:0,slots:ys([540.91,557.23,573.55,589.87])},
  it:{pg:0,slots:ys([606.19,622.51,638.83])},
  cit:{pg:0,pre:[{y:[665.38,681.7],key:'01999111'}],slots:ys([713.74,730.06,746.5])},
  aes:{pg:1,slots:ys([103.58,119.9,136.22,152.54])},
  gx:{pg:1,slots:ys([184.7,201.02,217.34,233.66,249.98])},
  core:{pg:1,pre:pre(['01417111','01417322','01418131','01418132'],[313.85,330.17,346.49,362.81,379.13]),slots:ys([379.13,395.45])},
  org:{pg:1,pre:pre(['01418141','01418371'],[443.93,460.25,476.59]),slots:[]},
  app:{pg:1,pre:pre(['01418221','01418261','01418321','01418390','01418490','01418497','01418499'],[492.91,509.23,525.55,541.87,558.19,574.51,590.83,607.15]),slots:[]},
  sw:{pg:1,pre:pre(['01418112','01418113','01418211','01418231','01418232'],[623.47,639.79,656.14,672.46,688.78,705.1]),slots:[]},
  sys:{pg:1,pre:pre(['01418111','01418236','01418331','01418332','01418351'],[721.42,737.74,754.06,770.38,786.7,818.86]),slots:[]},
  hw:{pg:2,pre:pre(['01418233'],[72.0,88.33]),slots:ys([88.33,104.66,120.98])},
  maj:{pg:2,slots:ys([202.1,218.42,234.74,251.06,267.38,283.73,300.05,316.37,332.69,349.01,365.33,381.65,397.97])},
  free:{pg:2,slots:ys([479.11,495.43,511.75,528.19])}
};

Object.entries({well:'well',ent:'ent',th:'lang',fl:'lang',it:'lang',cit:'cit',aes:'aes',gx:'aes',core:'core',org:'req',app:'req',sw:'req',sys:'req',hw:'req',maj:'maj',free:'free'}).forEach(([g,k])=>{LAYOUT[g].cx=CXG[k]});

const IMGS=TPL.map(src=>{const i=new Image();i.src=src;return i});
let imgsReady=false;
Promise.all(IMGS.map(i=>i.decode?i.decode():new Promise(ok=>{i.onload=ok}))).then(()=>{imgsReady=true;renderDoc()}).catch(()=>{});

function newPage(bg){
  const cv=document.createElement('canvas');cv.width=Math.round(PW*S);cv.height=Math.round(PH*S);
  const c=cv.getContext('2d');
  if(bg)c.drawImage(bg,0,0,cv.width,cv.height);else{c.fillStyle='#fff';c.fillRect(0,0,cv.width,cv.height)}
  c.setTransform(S,0,0,S,0,0);c.fillStyle='#000';c.textBaseline='alphabetic';
  return {cv,c};
}
//ขนาดตัวอักษร
function txt(c,s,x,y,size,align,maxW,bold){
  s=String(s==null?'':s);if(!s)return;
  let fs=size;c.font=(bold?'600 ':'')+fs+'px '+FONT;
  while(maxW&&fs>5.5&&c.measureText(s).width>maxW){fs-=0.3;c.font=(bold?'600 ':'')+fs+'px '+FONT}
  c.textAlign=align||'left';c.fillText(s,x,y);
}
let HL=true;
function drawRow(c,pi,y,code,name,cr,r,printed,cx){
  cx=cx||CX;
  const mid=(y[0]+y[1])/2,base=mid+3.6,ce=CODE_END[pi];
  const red=HL&&r&&isNF(r);
  if(red){c.save();c.fillStyle='rgba(255,0,0,0.16)';c.fillRect(X0,y[0],cx[10]-X0,y[1]-y[0]);c.restore();c.fillStyle='#c00000'}
  if(!printed){
    txt(c,code,X0+5,base,10,'left',ce-X0-7);
    txt(c,name,ce+5,base,10.5,'left',NAME_END-ce-9);
    txt(c,cr==null?'':cr,(NAME_END+cx[0])/2,base,10,'center');
  }
  if(r){
    const k=colOf(r.year,r.term);
    txt(c,r.grade,(cx[k]+cx[k+1])/2,base,10.5,'center');
    if(GP[r.grade]!=null)txt(c,GP[r.grade],(cx[9]+cx[10])/2,base,10.5,'center');
  }
  if(red)c.fillStyle='#000';
}

let docCanvases=[],docPos={};  
function renderDoc(forPdf){
  if(!imgsReady)return;
  HL=!forPdf;
  const mark=(r,pg,y)=>{if(!forPdf)docPos[r.id]={pg,y}};
  if(!forPdf)docPos={};
  const {eff,used,over}=alloc();
  const pick=r=>safeGrp(r.code)===r.group?r.code:(r.alt&&safeGrp(r.alt)===r.group?r.alt:r.code);
  const pages=IMGS.map(im=>newPage(im));
  const overflow=[];
  const byGroup={};
  rows.forEach(r=>{(byGroup[eff[r.id]]=byGroup[eff[r.id]]||[]).push(r)});
  Object.keys(byGroup).forEach(g=>{if(!LAYOUT[g])overflow.push(...byGroup[g])});

  let freeDelta=0;   // ระยะที่ตารางเลือกเสรีขยายลง (pt)
  Object.keys(LAYOUT).forEach(g=>{
    const L=LAYOUT[g],c=pages[L.pg].c;
    const items=(byGroup[g]||[]).slice().sort((a,b)=>colOf(a.year,a.term)-colOf(b.year,b.term));
    (L.pre||[]).forEach(p=>{
      const i=items.findIndex(r=>p.pfx?(r.code.startsWith(p.pfx)||(r.alt||'').startsWith(p.pfx)):(r.code===p.key||r.alt===p.key));
      if(i<0)return;
      const r=items.splice(i,1)[0];
      if(p.pfx){
        c.fillStyle='#fff';c.fillRect(X0+1.2,p.y[0]+1.2,CODE_END[L.pg]-X0-2.4,p.y[1]-p.y[0]-2.4);c.fillStyle='#000';
        txt(c,pick(r),X0+5,(p.y[0]+p.y[1])/2+3.6,10,'left',CODE_END[L.pg]-X0-7);
      }
      drawRow(c,L.pg,p.y,null,null,null,r,true,L.cx);mark(r,L.pg,p.y[0]);
    });
    let slots=L.slots;
    if(g==='free'&&items.length>slots.length){ // เลือกเสรีเกินช่อง: ต่อแถวเพิ่มใต้ตารางเดิม ส่วนอื่นคงเดิม
      const extra=Math.min(items.length-slots.length,FREE_EXTRA_MAX),last=slots[slots.length-1][1];
      const ext=Array.from({length:extra},(_,i)=>[last+i*RH,last+(i+1)*RH]);
      freeDelta=extra*RH;
      //ลบลายเซ็นเดิมในแบบฟอร์ม (จะวาดใหม่ที่ตำแหน่งต่ำลง)
      c.fillStyle='#fff';c.fillRect(60,last+1.4,440,SIG_END-last-1.4);c.fillStyle='#000';
      c.save();c.strokeStyle='#000';c.lineWidth=0.5;
      const xs=[X0,CODE_END[L.pg],NAME_END,...L.cx],bottom=last+freeDelta;
      xs.forEach(x=>{c.beginPath();c.moveTo(x,last);c.lineTo(x,bottom);c.stroke()});
      ext.forEach(e=>{c.beginPath();c.moveTo(X0,e[1]);c.lineTo(L.cx[10],e[1]);c.stroke()});
      c.restore();
      // ตัดภาพลายเซ็นเดิมจากพื้นหลังแบบฟอร์ม (พิกัด pt 300-500 x 575-611) มาวางที่ตำแหน่งใหม่ ได้เหมือนต้นฉบับเป๊ะ
      const bgi=IMGS[L.pg],bs=bgi.width/PW;
      c.drawImage(bgi,300*bs,575*bs,200*bs,36*bs,300,Math.round((575+freeDelta)*S)/S,200,36);   // ปัดให้ตรงพิกเซล ภาพไม่เบลอ
      slots=slots.concat(ext);
    }
    items.forEach((r,i)=>{
      if(i<slots.length){drawRow(c,L.pg,slots[i],pick(r),r.th,r.cr,r,false,L.cx);mark(r,L.pg,slots[i][0])}
      else overflow.push(r);
    });
  });

  //เตือนหน่วยกิตเกิน
  if(!forPdf)Object.keys(over).forEach(g=>{
    const L=LAYOUT[g];if(!L||!L.slots.length)return;
    const c=pages[L.pg].c,y=L.slots[L.slots.length-1][1],t=overText(over[g]);
    c.font='600 8px '+FONT;const w=c.measureText(t).width,x=L.cx[10]-3;
    c.fillStyle='#fdecea';c.strokeStyle='#c0392b';c.lineWidth=0.5;
    c.fillRect(x-w-6,y+1.2,w+8,10.5);c.strokeRect(x-w-6,y+1.2,w+8,10.5);
    c.fillStyle='#c0392b';c.textAlign='right';c.textBaseline='alphabetic';c.fillText(t,x-2,y+8.8);
    c.fillStyle='#000';c.textAlign='left';
  });

  //ชื่อ+รหัสนิสิต
  const h=pages[0].c;
  const field=(v,x1,x2)=>{
    h.fillStyle='#fff';h.fillRect(x1,74.5,x2-x1,13.8);h.fillStyle='#000';
    h.save();h.strokeStyle='#555';h.lineWidth=0.5;h.setLineDash([0.7,1.5]);
    h.beginPath();h.moveTo(x1+1,85.4);h.lineTo(x2-1,85.4);h.stroke();h.restore();
    txt(h,v,x1+3,83.6,11,'left',x2-x1-6);
  };
  field($('name').value,101.5,352);
  field($('sid').value,404.5,540);

  //สรุปหน่วยกิตที่ผ่านแล้ว 
  if(!forPdf){
  const U=ids=>ids.reduce((a,k)=>a+(used[k]||0),0);
  const ge=U(['well','ent','th','fl','it','cit','aes','gx']),mj=U(['core','org','app','sw','sys','hw','maj']),fr=used.free||0;
  txt(pages[2].c,`ศึกษาทั่วไป ${ge}/${TOTALS.ge} | เฉพาะ ${mj}/${TOTALS.major} | เลือกเสรี ${fr}/${FREE_MIN} | รวม ${ge+mj+fr}/${TOTALS.all}`,X0,552+freeDelta,10.5,'left',PW-2*X0,true);
  }

  const per=40;
  for(let o=0;o<overflow.length;o+=per){
    const pg=newPage(null),c=pg.c,part=overflow.slice(o,o+per);
    txt(c,'รายวิชาที่เกินช่องในแบบฟอร์ม (ต่อ) '+($('name').value||'')+' '+($('sid').value||''),X0,40,12,'left',PW-2*X0,true);
    const top=56,hh=44,rh=16.32,xs=[X0,CODE_END[1],NAME_END,...CX];
    c.lineWidth=0.7;c.strokeStyle='#000';
    const bottom=top+hh+part.length*rh;
    xs.forEach(x=>{c.beginPath();c.moveTo(x,top);c.lineTo(x,bottom);c.stroke()});
    for(let i=0;i<=part.length+1;i++){const yy=i===0?top:top+hh+(i-1)*rh;c.beginPath();c.moveTo(X0,yy);c.lineTo(CX[10],yy);c.stroke()}
    txt(c,'รหัสวิชา',(X0+CODE_END[1])/2,top+hh/2+3.5,10,'center');
    txt(c,'ชื่อวิชา (กลุ่ม)',(CODE_END[1]+NAME_END)/2,top+hh/2+3.5,10,'center');
    txt(c,'หน่วยกิต',(NAME_END+CX[0])/2,top+hh/2+3.5,7,'center',26);
    HEAD.forEach((t,i)=>txt(c,t,(CX[i]+CX[i+1])/2,top+hh/2+3,6.5,'center',CX[i+1]-CX[i]-2));
    txt(c,'ระดับคะแนน',(CX[9]+CX[10])/2,top+hh/2+3,6.5,'center',CX[10]-CX[9]-2);
    part.forEach((r,i)=>{
      const y0=top+hh+i*rh;
      drawRow(c,1,[y0,y0+rh],pick(r),r.th+' ('+lbl(eff[r.id])+')',r.cr,r,false);mark(r,pages.length,y0);
    });
    pages.push(pg);
  }

  if(forPdf)return pages.map(p=>p.cv);
  docCanvases=pages.map(p=>p.cv);
  const box=$('doc');box.innerHTML='';
  docCanvases.forEach(cv=>{cv.style.cssText='display:block;width:100%;height:auto;margin:0 0 10px;background:#fff;box-shadow:0 0 0 1px #ccc';box.appendChild(cv)});
}

function save(){try{localStorage.setItem(KEY,JSON.stringify({name:$('name').value,sid:$('sid').value,rows}))}catch(e){}}
function load(){try{const d=JSON.parse(localStorage.getItem(KEY)||'null');if(d){$('name').value=d.name||'';$('sid').value=d.sid||'';rows=Array.isArray(d.rows)?d.rows:[]}}catch(e){}}
function refresh(){renderList();renderDoc();save()}

//PDF
function pmsg(t,err){const m=$('pdfmsg');m.textContent=t;m.style.color=err?'#c0392b':''}
function loadScript(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.appendChild(s)})}
async function ensurePDF(){
  if(window.jspdf&&window.jspdf.jsPDF)return true;
  for(const u of ['https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js','https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js']){
    try{await loadScript(u);if(window.jspdf&&window.jspdf.jsPDF)return true}catch(e){}
  }
  return false;
}
//pop upเตือนสติไอพวกไร้สติ
function confirmNF(list){
  return new Promise(done=>{
    const ov=document.createElement('div');
    ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
    ov.style.cssText='position:fixed;left:0;top:0;right:0;bottom:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;z-index:9999';
    const btn='border:0;border-radius:999px;padding:10px 22px;font-size:15px;font-weight:600;cursor:pointer;font-family:inherit';
    ov.innerHTML=`<div style="background:#fff;border-radius:14px;max-width:380px;width:100%;padding:24px 20px;box-shadow:0 10px 40px rgba(0,0,0,.3);color:#222;font-family:inherit;text-align:center">
      <div style="font-size:18px;font-weight:700;color:#c0392b;margin-bottom:18px">มีวิชาไม่ทราบหมวดจัดหมวดก๊อน</div>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <button type="button" id="nfNo" style="${btn};background:#e5e7eb;color:#222">ยกเลิก</button>
        <button type="button" id="nfYes" style="${btn};background:#c0392b;color:#fff">ยืนยันดาวน์โหลด</button></div></div>`;
    const close=v=>{document.removeEventListener('keydown',key);ov.remove();done(v)};
    const key=e=>{if(e.key==='Escape')close(false)};
    document.addEventListener('keydown',key);
    ov.addEventListener('click',e=>{if(e.target===ov)close(false)});
    document.body.appendChild(ov);
    ov.querySelector('#nfYes').onclick=()=>close(true);
    ov.querySelector('#nfNo').onclick=()=>close(false);
    ov.querySelector('#nfNo').focus();
  });
}
async function makePDF(){
  if(!rows.length){pmsg('ยังไม่มีรายวิชา',1);return}
  const nf=rows.filter(isNF);
  if(nf.length&&!await confirmNF(nf)){pmsg('ยกเลิกการดาวน์โหลด',1);return}
  pmsg('สร้างอยู่ รอไม่ได้ก็ไปทำเอง');
  if(!await ensurePDF()){pmsg('โหลดตัวสร้าง PDF ไม่ได้ เอาใหม่เด้',1);return}
  try{
    const cvs=renderDoc(true);
    const pdf=new window.jspdf.jsPDF({unit:'pt',format:'a4',orientation:'portrait',compress:true});
    cvs.forEach((cv,i)=>{
      if(i)pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg',.95),'JPEG',0,0,595.28,841.89);
    });
    pdf.save('ใบตรวจหน่วยกิต-'+($('sid').value||'นิสิต')+'.pdf');
    pmsg('โหลดละ');
  }catch(e){console.error(e);pmsg('สร้าง PDF บ่ได: '+(e&&e.message||'ลองใหม่อีกครั้ง'),1)}
}

let armed=false;
$('clear').onclick=()=>{
  if(!armed){armed=true;$('clear').textContent='ต้องกรอกใหม่หมดเด้ คิดดีๆ';setTimeout(()=>{armed=false;$('clear').textContent='ล้างรายวิชาทั้งหมด'},3000);return}
  rows=[];armed=false;$('clear').textContent='ล้างรายวิชาทั้งหมด';refresh();
};
$('go').onclick=check;$('pdf').onclick=makePDF;
['name','sid'].forEach(id=>$(id).addEventListener('input',()=>{renderDoc();save()}));
if(document.fonts&&document.fonts.load)document.fonts.load('10px Sarabun').then(()=>renderDoc()).catch(()=>{});
// เลื่อนไปหาเอกสาร
const smooth=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
function scrollToEl(el){el.scrollIntoView({behavior:smooth(),block:'start'})}
// เลื่อนไปที่แถวของวิชานั้นในเอกสาร แล้วกระพริบให้เห็น
function locate(id){
  const p=docPos[id],cv=p&&docCanvases[p.pg];
  if(!cv){scrollToEl($('doc'));return}
  const k=cv.getBoundingClientRect().height/PH,top=cv.offsetTop+p.y*k;
  window.scrollTo({top:Math.max(0,cv.getBoundingClientRect().top+scrollY+p.y*k-innerHeight/3),behavior:smooth()});
  const f=document.createElement('div');f.className='flash';
  f.style.cssText=`top:${top}px;left:${cv.offsetLeft+X0*k}px;width:${(CX[10]-X0)*k}px;height:${RH*k}px`;
  $('doc').appendChild(f);setTimeout(()=>f.remove(),2600);
}
// ปุ่มลอย: ยังไม่ถึงเอกสาร = ไปเอกสาร, อยู่ที่เอกสารแล้ว = กลับไปแก้รายวิชา
const atDoc=()=>$('doc').getBoundingClientRect().top<innerHeight*0.5;
function fabState(){$('fab').textContent=atDoc()?'กลับไปแก้รายวิชา ↑':'ไปดูเอกสาร ↓'}
$('fab').onclick=()=>{
  if(atDoc()){const n=document.querySelector('#list .sec.bad');scrollToEl(n||$('listCard'))}
  else scrollToEl($('docCard'));
};
addEventListener('scroll',fabState,{passive:true});addEventListener('resize',fabState);
load();refresh();
fabState();