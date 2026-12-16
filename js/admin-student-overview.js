import {adminAccountService} from './admin-account-service.js';
import {httpsCallable} from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-functions.js';
import {renderAvatarPortrait} from './student-profile.js';

export async function loadStudentOverview(uid,host,avatar){
    const service=await adminAccountService();
    if(!host.isConnected)return;
    const {data}=await httpsCallable(service,'adminStudentOverview',{timeout:30000})({uid});
    if(!host.isConnected)return;
    renderAvatarPortrait(avatar,data.avatar,avatar.textContent);
    renderStudentOverview(host,data);
}

export function renderStudentOverview(host,{classroom,learning,support}){
    host.replaceChildren();
    function add(parent,tag,value=''){
        const element=document.createElement(tag);
        element.textContent=value;
        parent.append(element);
        return element;
    }
    const when=ms=>new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Manila'}).format(ms)+' PH';
    const paths={
        classroom:'M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6M10 10h4',
        learning:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
        support:'M12 2l9 4v6q-1 7-9 10-8-3-9-10V6zM8 12l3 3 5-6'
    };
    function section(kind,title,info){
        const card=add(host,'section');
        card.className='student-'+kind;
        const heading=add(card,'h3',title);
        const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
        icon.setAttribute('viewBox','0 0 24 24');
        icon.setAttribute('aria-hidden','true');
        icon.innerHTML='<path d="'+paths[kind]+'"/>';
        heading.prepend(icon);
        if(!info)add(card,'p','Could not load this section.');
        return card;
    }
    function field(card,label,value){
        const line=add(card,'div');
        line.className='student-fact';
        add(line,'span',label);
        add(line,'strong',value);
        return line;
    }
    const group=section('classroom','Classroom',classroom);
    if(classroom){
        const status=add(group,'b',classroom.status);
        status.className='enrollment-state';
        status.dataset.enrolled=String(classroom.status==='Enrolled');
        if(classroom.name)add(group,'p',classroom.name).className='student-class-name';
        if(classroom.teacher)field(group,'Teacher',classroom.teacher);
        if(classroom.joined)field(group,'Joined',when(classroom.joined));
    }
    const study=section('learning','Learning progress',learning);
    if(learning){
        const {total,completed,at,era,chapter}=learning;
        if(total){
            const percent=Math.round(100*completed/total);
            const progress=add(study,'div');
            progress.className='student-missions';
            const ring=add(progress,'b',percent+'%');
            ring.style.setProperty('--completed',percent+'%');
            const count=add(progress,'div');
            add(count,'strong',completed+' of '+total);
            add(count,'span','missions completed');
        }else add(study,'p','No active missions.');
        if(era||chapter)field(study,'Last saved location',[era,chapter].filter(Boolean).join(' · '));
        field(study,'Last saved learning',at?when(at):'No activity recorded');
    }
    const help=section('support','Account support',support);
    if(support){
        field(help,'Recovery method',support.recovery);
        field(help,'Name correction',support.namePending?'Awaiting teacher review':'No pending request')
            .classList.toggle('needs-review',support.namePending);
    }
}
