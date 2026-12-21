// BrowserBear uses a temporary slot in memory so the check leaves saved characters alone.
import { execFileSync } from "node:child_process";
const bear = (...args) => execFileSync("browserbear", [...args,"--profile","agent"], {encoding:"utf8",timeout:60000}).trim();
const origin = new URL(process.argv[2] || "http://localhost:5396");
async function checkVisi() {
  const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
  const q = s => document.querySelector(s);
  const click = s => q(s).click();
  let count = 0;
  function check(ok, name) { if (!ok) throw Error(name); count++; }
  const scene = window.broski;
  const field = name => [...document.querySelectorAll("#visi-options label")].find(l=>l.firstChild.textContent===name).lastElementChild;
  const choose = (name,value) => { const input=field(name); input.value=value; input.dispatchEvent(new Event("change",{bubbles:true})); };
  const activity = () => q("#visi-activity").textContent;
  if (innerWidth<900) click("#morebtn");
  click("#gear");click("#tab-look");
  for(const d of document.querySelectorAll("#visi-options details")) d.open=true;
  await wait(360);
  check(!q("#breakdown,#layers") && q("#pane-look #copy-look") && q("#pane-settings #copy-embed"), "Look controls");
  check(q("#movebtn").previousElementSibling.textContent==="Stage tools","Move");
  check(q("#personedit").textContent.trim()==="Customize your bot","People label");
  const panel=q("#visi-options"),play=q("#visi-accent");
  check(panel.offsetWidth>0 && panel.scrollWidth<=panel.clientWidth+1,"panel width");
  const share = q("#share-look");
  check(q("#pane-look").lastElementChild === share && share.offsetTop >= panel.offsetTop + panel.offsetHeight, "Visi sharing below saved characters");
  scene.setStyle("clay");
  check(q("#look-library").nextElementSibling === share, "Clay sharing stays under Style");
  scene.setStyle("visi");
  check(q("#pane-look").lastElementChild === share, "Visi sharing after switching back");
  check([...panel.querySelectorAll("button,select,summary")].every(b=>b.offsetHeight>=44),"tap sizes");
  check(!q("#visi-options select option[value=speaking]"),"no competing activity");
  if(field("Still").checked) field("Still").click();
  choose("Feeling","delighted");
  check(scene.selectedMood==="delighted" && q('#tray [data-feeling=delighted]').ariaPressed==="true","shared mood");
  scene.setFeeling("cry");await wait(160);
  check(field("Feeling").value==="deflated","Cry mapping");
  field("Hold").value="0.25";choose("Feeling","angry");await wait(500);
  check(scene.selectedMood===null && field("Feeling").value==="rest","timed release");
  field("Hold").value="0";choose("Feeling","warm");
  play.click();check(play.ariaPressed==="true","start accent");
  click("#tab-act");await wait(160);check(play.ariaPressed==="false","leave Look");
  click("#tab-look");play.click();scene.toggleGesture("sway");await wait(180);
  check(play.disabled && play.ariaPressed==="false" && scene.selectedMood==="warm","Act priority");
  scene.toggleGesture("sway");await wait(200);
  for (const [state,label] of [["thinking","thinking"],["listening","listening"],["speaking","speaking"],["searching","working"]]) {
    scene.setAssist(state);await wait(180);check(activity()===label && play.disabled,state);
  }
  scene.setAssist(null);await wait(220);
  choose("Form","ball");check(play.disabled,"ball");choose("Form","figure");
  field("Still").click();check(play.disabled,"still");field("Still").click();
  for(const name of ["call-on","chat-on"]) {
    document.body.classList.add(name);await wait(180);check(play.disabled,name);document.body.classList.remove(name);
  }
  await wait(200);
  check(!play.disabled,"release");
  let saved;
  const original=Storage.prototype;
  const read=original.getItem,write=original.setItem;
  try {
    original.getItem=function(k){return k==="emily.visi.3" ? saved : read.call(this,k)};
    original.setItem=function(k,v){if(k==="emily.visi.3")saved=v;else write.call(this,k,v)};
    click('[aria-label="Save slot 3"]');
    const data=JSON.parse(saved);
    check(!("activity" in data),"saved activity");
    saved=JSON.stringify({...data,activity:"speaking"});
    choose("Feeling","angry");click('[aria-label="Load slot 3"]');await wait(180);
    check(activity()==="idle" && scene.selectedMood==="warm","legacy slot");
  } finally {original.getItem=read;original.setItem=write}
  click("#tab-settings");click("#movebtn");await wait(300);
  check(q("#joy").offsetWidth>0,"joystick");
  check(scene.gl.getError()===0,"WebGL");
  return count;
}
for(const width of [1280,390,320]){
  const id=bear("open",origin.origin+"/visi-license.txt","--id");
  try {
    const result=bear("eval",id,`(async()=>{
      const f=document.createElement("iframe");f.width=${width};f.height=810;
      f.src="/?style=visi";document.body.replaceChildren(f);
      for(let i=0;i<120;i++){
        if(f.contentWindow?.broski?.visi) return f.contentWindow.eval(${JSON.stringify("("+checkVisi+")()")});
        await new Promise(r=>setTimeout(r,100));
      }
      throw Error("Visi unavailable")
    })()`);
    console.log(width,result,"Visi checks passed");
  }finally{bear("close",id)}
}
