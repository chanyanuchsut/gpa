'use strict';
// ดึงผลการเรียนจาก MyKU
// MyKU ไม่ยอมให้เว็บอื่นยิง API ตรง ๆ (CORS ให้แค่ https://my.ku.th) และ login ตอนนี้เป็น KU All Login (OAuth)
// เลยใช้ bookmarklet: ผู้ใช้ login MyKU เองตามปกติ แล้วกด bookmark ระหว่างอยู่หน้า my.ku.th
// bookmarklet จะใช้ token ที่ MyKU เก็บไว้ใน localStorage ของ my.ku.th ยิง checkGrades เอง แล้วส่งผลกลับมาหน้านี้ทาง #hash
// รหัสผ่านกับ token ไม่เคยออกจาก my.ku.th และไม่ถูกส่งมาที่เว็บนี้ (hash ไม่ถูกส่งไป server)

const MYKU_APP_KEY='txCR5732xYYWDGdd49M3R19o1OVwdRFc';
const MYKU_GRADES=new Set(['A','B+','B','C+','C','D+','D','F','S','U','P','W','I']);

// โค้ดที่จะรันบนหน้า my.ku.th (ห้ามอ้างตัวแปรข้างนอก ใส่ค่าที่ต้องใช้ผ่าน T/K)
function mykuScript(target){
  return `(async()=>{const T=${JSON.stringify(target)},K=${JSON.stringify(MYKU_APP_KEY)};
if(location.hostname!=='my.ku.th'){alert('เปิด my.ku.th แล้ว login ให้เรียบร้อยก่อน แล้วค่อยกดอันนี้บนหน้า MyKU');return}
let u={};try{u=JSON.parse(localStorage.getItem('user')||'{}')||{}}catch(e){}
const find=(o,k,d)=>{if(!o||typeof o!=='object'||d>6)return null;if(o[k]!=null&&typeof o[k]!=='object')return o[k];for(const v of Object.values(o)){const r=find(v,k,(d||0)+1);if(r!=null)return r}return null};
const tk=localStorage.getItem('accesstoken')||find(u,'accesstoken');
const s=(u.user&&u.user.student)||u.student||{};
let sc=String(s.stdCode||find(u,'stdCode')||'');
if(!tk){alert('หา token ของ MyKU ไม่เจอ ลองรีเฟรชหน้า MyKU หรือ login ใหม่แล้วกดอีกที');return}
if(!/^\\d{8,11}$/.test(sc)){sc=(prompt('หารหัสนิสิตไม่เจอ ใส่รหัสนิสิตเอง','')||'').trim();if(!sc)return}
let j;try{const r=await fetch('/myku/api/std-profile/checkGrades?idcode='+encodeURIComponent(sc),{headers:{'app-key':K,'x-access-token':tk}});
if(r.status===401){alert('session MyKU หมดอายุ รีเฟรชหน้า MyKU หรือ login ใหม่แล้วกดอีกที');return}j=await r.json()}catch(e){alert('ดึงเกรดไม่ได้: '+e);return}
if(!j||j.code!=='success'){alert('ดึงเกรดไม่ได้: '+((j&&j.message)||'ไม่รู้สาเหตุ'));return}
const g=[];(j.results||[]).forEach(y=>(y.grade||[]).forEach(x=>g.push([x.subject_code,x.subject_name_th,x.subject_name_en,x.credit,x.grade,x.registration_year,x.registration_semester,y.academicYear])));
const nm=[(s.titleTh||'')+(s.firstNameTh||''),s.lastNameTh||''].join(' ').trim();
const b=btoa(unescape(encodeURIComponent(JSON.stringify({v:1,sid:sc,name:nm,g}))));
if(/^https?:/.test(T)){const w=window.open(T+'#myku='+b,'_blank');if(w)return}
try{await navigator.clipboard.writeText('MYKU:'+b);alert('copy ผลการเรียนแล้ว '+g.length+' วิชา เอาไปวางในช่องรายวิชาแล้วกด ตรวจ')}catch(e){prompt('copy ข้อความนี้ไปวางในช่องรายวิชาแล้วกด ตรวจ','MYKU:'+b)}})();`;
}
const mykuTarget=()=>location.protocol==='file:'?'':location.origin+location.pathname;
const mykuBookmarklet=()=>'javascript:'+encodeURIComponent(mykuScript(mykuTarget()));

function mykuDecode(b){
  const bin=atob(String(b).replace(/\s+/g,'').replace(/-/g,'+').replace(/_/g,'/'));
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
}
const mykuTerm=(sem,label)=>{
  const l=String(label||'');
  if(/ฤดูร้อน|summer/i.test(l))return 'ฤดูร้อน';
  sem=+sem;return sem===1?'ต้น':sem===2?'ปลาย':(sem===0||sem===3)?'ฤดูร้อน':null;
};
// แปลงข้อมูลจาก checkGrades เป็นรายวิชาของหน้านี้ (ปีที่ = ปีการศึกษาที่ลง - ปีที่เข้า + 1)
function mykuItems(d){
  const list=Array.isArray(d.g)?d.g:[];
  const be=y=>{y=+y;return y&&y<2400?y+543:y};
  const yrs=list.map(x=>be(x[5])).filter(Boolean);
  const minY=yrs.length?Math.min(...yrs):0;
  const pfx=/^\d{2}/.test(d.sid||'')?2500+(+String(d.sid).slice(0,2)):0;
  const entry=pfx&&(!minY||pfx<=minY)?pfx:minY;
  const items=[],skip=[];
  list.forEach(x=>{
    const code=String(x[0]||'').trim().replace(/-\d+$/,'');
    const grade=String(x[4]||'').trim().toUpperCase();
    const term=mykuTerm(x[6],x[7]),ry=be(x[5]);
    if(!code||!MYKU_GRADES.has(grade)||!term||!ry){skip.push(code||'?');return}
    const year=Math.min(4,Math.max(1,ry-entry+1));
    const cr=parseFloat(x[3]);
    items.push({code,th:String(x[1]||'').trim()||code,en:String(x[2]||'').trim(),cr:isNaN(cr)?0:cr,grade,year,term});
  });
  return {items,skip};
}
function mykuImport(d){
  if(!d||!Array.isArray(d.g)){msg('ข้อมูลจาก MyKU ผิดรูปแบบ',1);return}
  if(d.name&&!$('name').value.trim())$('name').value=d.name;
  if(d.sid&&!$('sid').value.trim())$('sid').value=d.sid;
  const {items,skip}=mykuItems(d);
  const res=addItems(items);
  reportAdd(res,'ดึงจาก MyKU: ');
  if(skip.length){const m=$('msg');m.textContent+=' | ข้าม '+skip.length+' วิชาที่ยังไม่มีเกรด: '+skip.join(', ')}
  refresh();
  $('msg').scrollIntoView({block:'center'});
}
function mykuFromText(t){
  try{mykuImport(mykuDecode(t.trim().replace(/^MYKU:/,'')));$('paste').value=''}
  catch(e){console.error(e);msg('อ่านโค้ด MYKU ไม่ออก copy มาไม่ครบป่าว',1)}
}
function mykuFromHash(){
  const m=location.hash.match(/^#myku=(.+)$/);if(!m)return;
  history.replaceState(null,'',location.pathname+location.search);   // ลบออกจาก URL ไม่ให้ค้างใน history/แชร์ลิงก์ติดไป
  try{mykuImport(mykuDecode(decodeURIComponent(m[1])))}catch(e){console.error(e);msg('อ่านข้อมูลจาก MyKU ไม่ออก ลองกดใหม่',1)}
}

(function initMyku(){
  const bm=$('mykuBm');
  if(bm){
    bm.href=mykuBookmarklet();
    bm.addEventListener('click',e=>{e.preventDefault();mykuMsg('อย่ากดตรงนี้ ลากปุ่มนี้ไปวางที่แถบ Bookmark แล้วไปกดตอนอยู่หน้า my.ku.th')});
  }
  const cp=$('mykuCopy');
  if(cp)cp.onclick=async()=>{
    try{await navigator.clipboard.writeText(mykuBookmarklet());mykuMsg('copy แล้ว สร้าง bookmark ใหม่แล้ววางเป็น URL')}
    catch(e){prompt('copy อันนี้ไปใส่เป็น URL ของ bookmark',mykuBookmarklet())}
  };
  if(location.protocol==='file:')mykuMsg('เปิดไฟล์ตรง ๆ (file://) อยู่ กดบน MyKU แล้วจะ copy โค้ด MYKU: มาให้วางในช่องรายวิชาแทน');
  mykuFromHash();
  window.addEventListener('hashchange',mykuFromHash);
})();
function mykuMsg(t){const m=$('mykumsg');if(m)m.textContent=t}
