const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

function setup(){
  const window={},document={documentElement:{},addEventListener(){}};
  const media={matches:false,addEventListener(type,fn){this.change=fn;}};
  const tokens={'--ease':'ease','--dur-1':'.11s','--dur-2':'.18s','--dur-3':'.26s'};
  const getComputedStyle=node=>node===document.documentElement?{getPropertyValue:k=>tokens[k]}:node.style;
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/motion.js'),'utf8'),
    {window,document,matchMedia:()=>media,getComputedStyle});
  const calls=[];
  const node={isConnected:true,textContent:'¥1,000',style:{opacity:'0.7',translate:'0px 2px'},
    animate(frames,options){
      const a={frames,options,cancel(){this.cancelled=true;},finish(){this.finished=true;}};
      calls.push(a);
      return a;
    }};
  return {motion:window.LDMotion,node,calls,media};
}

test('数值立即显示最终值，重复值不重播，快速反向切换从当前帧接续',()=>{
  const {motion,node,calls}=setup();
  motion.value(node,'¥1,250');
  assert.equal(node.textContent,'¥1,250');
  motion.value(node,'¥1,250');
  assert.equal(calls.length,1);
  assert.equal(calls[0].options.duration,180);
  motion.value(node,'¥100');
  assert.equal(node.textContent,'¥100');
  assert.ok(calls[0].cancelled);
  assert.deepEqual({...calls[1].frames[0]},node.style);
  calls[0].oncancel();
  motion.value(node,'—');
  assert.equal(node.textContent,'—');
  assert.ok(calls[1].cancelled);
});

test('中途打开减少动态效果，已有动画立即结束，下一次更新和关闭无需等待',()=>{
  const {motion,node,calls,media}=setup();
  motion.enter(node,1);
  media.matches=true;
  media.change();
  assert.ok(calls[0].finished);
  motion.value(node,'¥0');
  assert.equal(node.textContent,'¥0');
  node.remove=()=>{node.removed=true;};
  motion.dismiss(node);
  assert.ok(node.removed);
  assert.equal(calls.length,1);
});
