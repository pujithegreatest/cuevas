// Uses the actual web camera component with a deterministic, local camera stream.
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript"),assert=require("node:assert/strict");
const { chromium }=require("playwright");
const { PNG }=require("pngjs");
const root=path.resolve(__dirname,"..");
function component(file) {
  return ts.transpileModule(fs.readFileSync(path.join(root,"src/components",file),"utf8"),{
    compilerOptions:{jsx:ts.JsxEmit.React,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
  }).outputText;
}
const matrices=require("./read-story-grade-matrices.cjs");
async function main() {
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  try {
    const page=await browser.newPage({viewport:{width:360,height:640}});
    const errors=[];page.on("pageerror",e=>errors.push(String(e)));
    await page.route("http://localhost:19091/**",r=>r.fulfill({body:"<body style='margin:0'><div id='root'></div></body>",contentType:"text/html"}));
    await page.goto("http://localhost:19091/");
    const libs={react:"react/cjs/react.production.js","react-dom":"react-dom/cjs/react-dom.production.js",
      scheduler:"scheduler/cjs/scheduler.production.js",client:"react-dom/cjs/react-dom-client.production.js"};
    await page.addScriptTag({content:"window.modules={};window.require=(id)=>modules[id];"});
    for(const [id,lib] of Object.entries(libs)) {
      await page.addScriptTag({content:"{const exports=modules["+JSON.stringify(id)+"]={};"+fs.readFileSync(path.join(root,"node_modules",lib),"utf8")+"}"});
    }
    await page.addScriptTag({content:"{const exports={};"+component("GradedPhotoCamera.web.tsx")+";window.Camera=exports.default;}"});
    await page.evaluate(()=>{
      const input=document.createElement("canvas");input.width=360;input.height=640;
      const ctx=input.getContext("2d");
      function draw(){ctx.fillStyle="rgb(57,109,172)";ctx.fillRect(0,0,360,640);ctx.fillStyle="rgb(212,143,74)";ctx.fillRect(180,0,180,640);}
      draw();setInterval(draw,32);
      Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:async()=>input.captureStream(24)});
      const React=modules.react,root=modules.client.createRoot(document.getElementById("root"));
      window.cameraRef=React.createRef();
      window.renderGrade=m=>root.render(React.createElement(Camera,{ref:cameraRef,grade:m,facing:"back",onReady:()=>{},onFailure:()=>{throw Error("Camera failed");}}));
    });
    for(const [id,m] of Object.entries(matrices).filter(([,m])=>m)) {
      await page.evaluate(m=>renderGrade(m),m);
      const pixels=await page.evaluate(async m=>{
        let saved;
        for(let attempt=0;attempt<100 && !saved;attempt++){
          try{saved=await window.cameraRef.current.capture(m);}catch{await new Promise(r=>setTimeout(r,50));}
        }
        if(!saved) throw Error("No graded frame was available at the shutter");
        const jpeg=new Image();jpeg.src=saved;await jpeg.decode();
        const c=document.createElement("canvas"); c.width=720;c.height=1280;
        const ctx=c.getContext("2d");ctx.drawImage(jpeg,0,0);
        return [180,540].map(x=>Array.from(ctx.getImageData(x,640,1,1).data).slice(0,3));
      },m);
      const screenshot=PNG.sync.read(await page.locator("canvas").screenshot());
      for(const [i,rgb] of [[57,109,172],[212,143,74]].entries()) {
        const off=(Math.floor(screenshot.height/2)*screenshot.width+Math.floor(screenshot.width*(i?0.75:0.25)))*4;
        for(let k=0;k<3;k++) {
          const j=k*5,expected=Math.min(255,Math.max(0,m[j]*rgb[0]+m[j+1]*rgb[1]+m[j+2]*rgb[2]+(m[j+3]+m[j+4])*255));
          assert.ok(Math.abs(screenshot.data[off+k]-expected)<8,id+" viewfinder "+k);
          assert.ok(Math.abs(screenshot.data[off+k]-pixels[i][k])<5,id+" JPEG "+k);
        }
      }
    }
    assert.deepEqual(errors,[]);console.log("19 real WebGL viewfinder grades matched their reference pixels and shutter JPEG.");
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
