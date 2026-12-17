const fs=require('node:fs'),path=require('node:path');
const controller=fs.readFileSync(path.join(__dirname,'../../js/learning-view.js'),'utf8');
module.exports=`
async function checkLearningHeader(check) {
    const buttons=document.querySelectorAll('[data-learning-fullscreen]');
    check(buttons.length===1&&!document.querySelector('[data-learning-navigation]'),'Expected one focus control');
    let active=null;
    Object.defineProperties(document,{
        fullscreenEnabled:{value:true,configurable:true},
        fullscreenElement:{get:()=>active,configurable:true}
    });
    const change=value=>{active=value;document.dispatchEvent(new Event('fullscreenchange'));};
    document.documentElement.requestFullscreen=async()=>change(document.documentElement);
    document.exitFullscreen=async()=>change(null);
    ${controller}
    const button=buttons[0];
    check(!button.hidden&&button.getBoundingClientRect().width>=44,'Expand control is hidden or too small');
    check(!button.textContent.trim()&&button.title==='Enter full screen','Expected icon and accessible name');
    button.click();
    check(button.title==='Exit full screen'&&getComputedStyle(button.querySelector('.view-expand')).display==='none','Missing collapse icon');
    change(null);
    check(button.title==='Enter full screen'&&getComputedStyle(button.querySelector('.view-collapse')).display==='none','External fullscreen exit left stale icon');
    button.click();button.click();
    check(!active,'Collapse button failed');
}
`;
