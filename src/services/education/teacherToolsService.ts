export type QuestionKind = 'mcq'|'multiple-select'|'true-false'|'fill-blank'|'short'|'long';
export interface PaperQuestion { id:string; text:string; kind:QuestionKind; options:string[]; answer:string; marks:number; topic:string; difficulty:'easy'|'medium'|'hard'; }
export interface PaperSection { id:string; title:string; questions:PaperQuestion[]; }
export interface ReportSubject { name:string; max:number; marks:number; pass:number; }
export interface StudentRecord { name:string; roll:string; className:string; section:string; subjects:ReportSubject[]; attendance:number; remarks:string; }
export interface Seat { row:number; col:number; student:string|null; locked:boolean; }
export interface TimetableSlot { day:string; period:number; subject:string; teacher:string; room:string; }
export interface TimetableConflict { type:'teacher'|'room'; day:string; period:number; value:string; }
export function sumQuestionMarks(sections:PaperSection[]):number { return sections.reduce((s,x)=>s+x.questions.reduce((n,q)=>n+(Number.isFinite(q.marks)&&q.marks>0?q.marks:0),0),0); }
export function validatePaper(sections:PaperSection[], maximum:number) { const total=sumQuestionMarks(sections); const questions=sections.flatMap(s=>s.questions); const validMaximum=Number.isFinite(maximum)&&maximum>0; return {total,valid:validMaximum&&questions.length>0&&questions.every(q=>q.text.trim()&&Number.isFinite(q.marks)&&q.marks>0)&&Math.abs(total-maximum)<1e-9,empty:questions.length===0,missingAnswers:questions.filter(q=>!q.answer.trim()).length}; }
export function calculateReportCard(student:StudentRecord, gradeBands:Array<{min:number;grade:string}>=[{min:90,grade:'A+'},{min:80,grade:'A'},{min:70,grade:'B'},{min:60,grade:'C'},{min:50,grade:'D'},{min:0,grade:'F'}]) {
 const subjects=student.subjects.map(s=>({...s,percentage:s.max>0?s.marks/s.max*100:0,grade:gradeBands.find(g=>s.max>0&&s.marks/s.max*100>=g.min)?.grade??'N/A',passed:s.max>0&&s.marks>=s.pass}));
 const max=subjects.reduce((n,s)=>n+s.max,0),marks=subjects.reduce((n,s)=>n+s.marks,0);
 return {subjects,max,marks,percentage:max?marks/max*100:0,result:subjects.length>0&&subjects.every(s=>s.passed)?'PASS':'NEEDS REVIEW'};
}
export function parseStudentCsv(csv:string):StudentRecord[] {
 const lines=csv.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()); if(lines.length<2) throw new Error('CSV must include a header and at least one student.');
 const split=(line:string)=>{const out:string[]=[];let cur='',quoted=false;for(let i=0;i<line.length;i++){const c=line[i];if(c==='"'&&line[i+1]==='"'&&quoted){cur+='"';i++;}else if(c==='"')quoted=!quoted;else if(c===','&&!quoted){out.push(cur.trim());cur='';}else cur+=c;}if(quoted)throw new Error('CSV contains an unclosed quote.');out.push(cur.trim());return out;};
 const headers=split(lines[0]).map(x=>x.toLowerCase());const nameIndex=headers.indexOf('name'),rollIndex=headers.indexOf('roll');if(nameIndex<0||rollIndex<0)throw new Error('CSV headers must include name and roll.');
 return lines.slice(1).map((line,i)=>{const c=split(line);if(!c[nameIndex]||!c[rollIndex])throw new Error('Missing name or roll number on row '+(i+2)+'.');return {name:c[nameIndex],roll:c[rollIndex],className:c[headers.indexOf('class')]||'',section:c[headers.indexOf('section')]||'',subjects:[],attendance:0,remarks:''};});
}
export function createSeatingPlan(names:string[],rows:number,cols:number,locked:Seat[]=[],rng:()=>number=Math.random):Seat[] {
 if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||rows*cols>500)throw new Error('Choose between 1 and 500 seats.');
 const fixed=locked.filter(s=>s.locked&&s.row>=0&&s.row<rows&&s.col>=0&&s.col<cols);
 const positions=new Set(fixed.map(s=>s.row+':'+s.col));if(positions.size!==fixed.length)throw new Error('A seat cannot be locked more than once.');
 const used=new Set(fixed.map(s=>s.student).filter(Boolean));if(used.size!==fixed.filter(s=>s.student).length)throw new Error('A student cannot occupy multiple locked seats.');
 const available=names.filter(n=>n.trim()&&!used.has(n));for(let i=available.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[available[i],available[j]]=[available[j],available[i]];}
 let index=0;return Array.from({length:rows*cols},(_,i)=>{const row=Math.floor(i/cols),col=i%cols,lock=fixed.find(s=>s.row===row&&s.col===col);return lock?{...lock}:{row,col,student:available[index++]??null,locked:false};});
}
export function pickRandomStudents(names:string[],count:number,excluded:string[]=[],rng:()=>number=Math.random):string[] {
 const unique=[...new Set(names.map(x=>x.trim()).filter(Boolean))].filter(x=>!excluded.includes(x));
 if(!Number.isInteger(count)||count<1||count>unique.length)throw new Error('Selection count must be between 1 and the number of eligible students.');
 for(let i=unique.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[unique[i],unique[j]]=[unique[j],unique[i]];}return unique.slice(0,count);
}
export function findTimetableConflicts(slots:TimetableSlot[]):TimetableConflict[] {
 const seen=new Map<string,TimetableSlot>(),conflicts:TimetableConflict[]=[];
 for(const s of slots){
  if(!s.subject.trim())continue;
  const normalizedDay=s.day.trim().toLowerCase();
  for(const [type,value] of [['teacher',s.teacher],['room',s.room]] as const){
   const normalizedValue=value.trim().toLowerCase();
   if(!normalizedValue)continue;
   const key=[type,normalizedDay,s.period,normalizedValue].join('|');
   if(seen.has(key))conflicts.push({type,day:s.day.trim(),period:s.period,value:value.trim()});
   else seen.set(key,s);
  }
 }
 return conflicts;
}
export function createLessonPlan(input:{topic:string;subject:string;className:string;duration:number;objectives:string;materials:string;activities:string;assessment:string;homework:string}) {
 if(!input.topic.trim()||!input.subject.trim()||!Number.isFinite(input.duration)||input.duration<1)throw new Error('Enter a topic, subject and a positive lesson duration.');
 return {...input,createdAt:new Date().toISOString(),timeBlocks:[{label:'Introduction',minutes:Math.round(input.duration*.15)},{label:'Teaching & demonstration',minutes:Math.round(input.duration*.4)},{label:'Guided practice',minutes:Math.round(input.duration*.25)},{label:'Assessment & closure',minutes:input.duration-Math.round(input.duration*.15)-Math.round(input.duration*.4)-Math.round(input.duration*.25)}]};
}
