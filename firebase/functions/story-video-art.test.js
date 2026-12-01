const test=require("node:test"), assert=require("node:assert/strict"), fs=require("node:fs");
const {execFileSync}=require("node:child_process"), ff=require("ffmpeg-static");
const manifest=require("./story-art/manifest.json"), {artRecipe,recipeTint}=require("./story-video-art");
function frameHashes(id, start) {
  const {asset,graph}=artRecipe(id,true,start,null,2);
  const log=execFileSync(ff,["-v","error","-f","lavfi","-i","color=gray:s=320x240:r=30:d=1",
    "-framerate","30","-i",asset,"-filter_complex",graph,"-map","[outv]","-frames:v","24","-f","framemd5","-"],{encoding:"utf8"});
  return log.split("\n").filter(l=>l.startsWith("0,")).map(l=>l.split(",").at(-1).trim());
}
test("installed builds keep their original atlases and v2 selects compact artwork",()=>{
  const legacy = Object.keys(manifest).filter(key=>!key.startsWith("v2-"));
  assert.equal(legacy.length,33);
  for (const key of legacy) {
    const [mode,id]=key.split("-");
    const oldArt = artRecipe(id,mode==="live",0,null,1).asset;
    const newArt = artRecipe(id,mode==="live",0,null,2).asset;
    assert.ok(fs.existsSync(oldArt));
    assert.ok(fs.existsSync(newArt));
    assert.ok(oldArt.endsWith("/"+key+".webp"));
    const compact = mode === "live" || ["heatwave","thermal","predator","scanner"].includes(id);
    assert.ok(newArt.endsWith("/"+(compact?"v2-":"")+key+".webp"));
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
