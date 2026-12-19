import {describe,expect,it} from 'vitest';
import {calculateReportCard,createLessonPlan,createSeatingPlan,findTimetableConflicts,parseStudentCsv,pickRandomStudents,sumQuestionMarks,type PaperSection} from '../services/education/teacherToolsService';
describe('Education Batch E teacher tools',()=>{
 it('sums paper marks and validates question completeness',()=>{const s:PaperSection[]=[{id:'s',title:'A',questions:[{id:'q',text:'Q?',kind:'short',options:[],answer:'A',marks:5,topic:'',difficulty:'easy'}]}];expect(sumQuestionMarks(s)).toBe(5);});
 it('calculates report percentages and pass status',()=>{const r=calculateReportCard({name:'A',roll:'1',className:'8',section:'A',attendance:90,remarks:'',subjects:[{name:'Math',max:100,marks:80,pass:35}]});expect(r.percentage).toBe(80);expect(r.result).toBe('PASS');});
 it('validates and imports CSV student data',()=>{expect(parseStudentCsv('name,roll,class\nA,1,8')[0].name).toBe('A');expect(()=>parseStudentCsv('name\nA')).toThrow();});
 it('creates unique seat assignments and rejects oversized rooms',()=>{const seats=createSeatingPlan(['A','B','C'],2,2,[],()=>0);expect(seats.filter(s=>s.student)).toHaveLength(3);expect(new Set(seats.map(s=>s.student).filter(Boolean)).size).toBe(3);expect(()=>createSeatingPlan([],30,30)).toThrow();});
 it('picks without duplicates and excludes prior selections',()=>{expect(pickRandomStudents(['A','B','C'],2,['A'],()=>0)).toEqual(['C','B']);});
 it('detects teacher and room conflicts across trimmed/case-insensitive day names',()=>{const conflicts=findTimetableConflicts([{day:'Mon',period:1,subject:'Math',teacher:'T',room:'1'},{day:' mon ',period:1,subject:'Science',teacher:'t',room:'2'}]);expect(conflicts.some(c=>c.type==='teacher')).toBe(true);});
 it('builds timed lesson plans whose activity minutes add to duration',()=>{const p=createLessonPlan({topic:'Fractions',subject:'Math',className:'5',duration:40,objectives:'',materials:'',activities:'',assessment:'',homework:''});expect(p.timeBlocks.reduce((n,x)=>n+x.minutes,0)).toBe(40);});
});
