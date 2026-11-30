const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs");
const {execFileSync}=require("node:child_process"), ff=require("ffmpeg-static");
const manifest=require("./story-art/manifest.json"), {artRecipe,recipeTint}=require("./story-video-art");
function frameHashes(id, start) {
  const {asset,graph}=artRecipe(id,true,start,null);
  const log=execFileSync(ff,["-v","error","-f","lavfi","-i","color=gray:s=320x240:r=30:d=1",
    "-framerate","30","-i",asset,"-filter_complex",graph,"-map","[outv]","-frames:v","24","-f","framemd5","-"],{encoding:"utf8"});
  return log.split("\n").filter(l=>l.startsWith("0,")).map(l=>l.split(",").at(-1).trim());
}
test("all 33 reviewed video looks have a packaged atlas, and unknown paths cannot be selected",()=>{
  assert.equal(Object.keys(manifest).length,33);
  for (const key of Object.keys(manifest)) {
    const [mode,id]=key.split("-");
    assert.ok(fs.existsSync(artRecipe(id,mode==="live",0,null).asset));
  }
  assert.throws(()=>artRecipe("../other",true,0,null));
  assert.equal(recipeTint(null,{tintColor:"not-a-color",tintOpacity:.5}),null);
});
test("each redesigned HUD moves in the encoded output; trims preserve the original frame",()=>{
  for (const id of ["hologram","glitch","xray","infrared","thermal","radioactive"]) {
    const full=frameHashes(id,0),trim=frameHashes(id,500);
    assert.ok(new Set(full).size >= 4,id);
    assert.equal(full[15],trim[0],id);
  }
});
