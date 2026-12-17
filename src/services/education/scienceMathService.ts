export type Pair = { re: number; im: number };

export function solveLinearEquation(input: string): { valid: boolean; result?: string; error?: string } {
  const match = input.replace(/\s+/g, '').match(/^(.+?)=(.+)$/);
  if (!match) return { valid: false, error: 'Enter an equation with one equals sign, for example 2x + 3 = 11.' };
  const parseSide = (source: string): [number, number] | null => {
    const tokens = source.match(/[+-]?[^+-]+/g);
    if (!tokens) return null;
    let a = 0; let b = 0;
    for (const token of tokens) {
      const t = token.replace(/\*/g, '');
      if (/[()]/.test(t)) return null;
      if (/^[+-]?(?:\d*\.?\d+)?x$/i.test(t)) {
        const coefficient = t.replace(/x/i, '');
        a += coefficient === '' || coefficient === '+' ? 1 : coefficient === '-' ? -1 : Number(coefficient);
      } else if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(t)) b += Number(t);
      else return null;
    }
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : null;
  };
  const left = parseSide(match[1]); const right = parseSide(match[2]);
  if (!left || !right) return { valid: false, error: 'Supported format: sums of constants and coefficient·x terms (for example 2x + 3 = 11).' };
  const coefficient = left[0] - right[0]; const constant = right[1] - left[1];
  if (Math.abs(coefficient) < 1e-12) return Math.abs(constant) < 1e-12
    ? { valid: true, result: 'Infinitely many solutions (identity).' }
    : { valid: true, result: 'No solution (inconsistent equation).' };
  return { valid: true, result: 'x = ' + Number((constant / coefficient).toPrecision(12)) };
}

export function solveQuadratic(a: number, b: number, c: number) {
  if (![a,b,c].every(Number.isFinite) || a === 0) return { valid:false, error:'Enter finite coefficients and ensure a is not zero.' };
  const d=b*b-4*a*c;
  if (d >= 0) {
    const root=Math.sqrt(Math.max(0,d));
    const q=-0.5*(b+Math.sign(b || 1)*root);
    const r1=q/a; const r2=Math.abs(q)<1e-14 ? -b/(2*a) : c/q;
    return {valid:true, discriminant:d, nature:d===0?'Repeated real root':'Two real roots', roots:[r1,r2], vertex:{x:-b/(2*a),y:(4*a*c-b*b)/(4*a)}, axis:-b/(2*a), direction:a>0?'Opens upward':'Opens downward'};
  }
  return {valid:true,discriminant:d,nature:'Two complex conjugate roots',roots:[{re:-b/(2*a),im:Math.sqrt(-d)/(2*a)},{re:-b/(2*a),im:-Math.sqrt(-d)/(2*a)}],vertex:{x:-b/(2*a),y:(4*a*c-b*b)/(4*a)},axis:-b/(2*a),direction:a>0?'Opens upward':'Opens downward'};
}

export type Matrix = number[][];
export function matrixOperation(a: Matrix, b: Matrix | null, op: 'add'|'subtract'|'multiply'|'transpose'|'determinant'|'inverse'|'trace'|'scalar', scalar=1) {
  const rows=a.length, cols=a[0]?.length ?? 0;
  if (!rows || !cols || a.some(r=>r.length!==cols || r.some(v=>!Number.isFinite(v)))) throw new Error('Matrix A must be a non-empty rectangular matrix of finite numbers.');
  if (op==='transpose') return a[0].map((_,j)=>a.map(r=>r[j]));
  if (op==='scalar') return a.map(r=>r.map(v=>v*scalar));
  if (op==='trace') { if(rows!==cols) throw new Error('Trace requires a square matrix.'); return a.reduce((s,r,i)=>s+r[i],0); }
  if (op==='determinant' || op==='inverse') {
    if(rows!==cols) throw new Error('This operation requires a square matrix.');
    const m=op==='inverse'?a.map((r,i)=>[...r,...r.map((_,j)=>i===j?1:0)]):a.map(r=>[...r]); let det=1;
    for(let i=0;i<rows;i++){ let pivot=i; for(let k=i+1;k<rows;k++) if(Math.abs(m[k][i])>Math.abs(m[pivot][i])) pivot=k;
      if(Math.abs(m[pivot][i])<1e-12){ if(op==='determinant') return 0; throw new Error('Matrix is singular and has no inverse.'); }
      if(pivot!==i){[m[pivot],m[i]]=[m[i],m[pivot]];det*=-1;}
      const p=m[i][i];det*=p;
      if(op==='inverse'){ for(let j=0;j<rows*2;j++)m[i][j]/=p; }
      for(let k=0;k<rows;k++){if(k===i)continue;const f=op==='inverse'?m[k][i]:m[k][i]/p;for(let j=0;j<(op==='inverse'?rows*2:rows);j++){m[k][j]-=f*m[i][j];}}
    }
    return op==='determinant'?det:m.map(r=>r.slice(rows));
  }
  if(!b || !b.length || b.some(r=>r.some(v=>!Number.isFinite(v)))) throw new Error('Enter a valid Matrix B.');
  if(op==='add'||op==='subtract'){if(rows!==b.length||cols!==b[0].length)throw new Error('Addition and subtraction require matrices of equal dimensions.');return a.map((r,i)=>r.map((v,j)=>op==='add'?v+b[i][j]:v-b[i][j]));}
  if(cols!==b.length)throw new Error('For multiplication, columns in A must equal rows in B.');
  return a.map(r=>b[0].map((_,j)=>r.reduce((s,v,k)=>s+v*b[k][j],0)));
}

const ELEMENTS: Array<[string,string,number,string]> = [
['H','Hydrogen',1.008,'nonmetal'],['He','Helium',4.0026,'noble gas'],['Li','Lithium',7,'alkali metal'],['Be','Beryllium',9,'alkaline earth'],['B','Boron',10.81,'metalloid'],['C','Carbon',12.011,'nonmetal'],['N','Nitrogen',14.007,'nonmetal'],['O','Oxygen',15.999,'nonmetal'],['F','Fluorine',18.998,'halogen'],['Ne','Neon',20.18,'noble gas'],
['Na','Sodium',22.99,'alkali metal'],['Mg','Magnesium',24.305,'alkaline earth'],['Al','Aluminium',26.982,'post-transition metal'],['Si','Silicon',28.085,'metalloid'],['P','Phosphorus',30.974,'nonmetal'],['S','Sulfur',32.06,'nonmetal'],['Cl','Chlorine',35.45,'halogen'],['Ar','Argon',39.948,'noble gas'],['K','Potassium',39.098,'alkali metal'],['Ca','Calcium',40.078,'alkaline earth'],
['Sc','Scandium',44.956,'transition metal'],['Ti','Titanium',47.867,'transition metal'],['V','Vanadium',50.942,'transition metal'],['Cr','Chromium',51.996,'transition metal'],['Mn','Manganese',54.938,'transition metal'],['Fe','Iron',55.845,'transition metal'],['Co','Cobalt',58.933,'transition metal'],['Ni','Nickel',58.693,'transition metal'],['Cu','Copper',63.546,'transition metal'],['Zn','Zinc',65.38,'transition metal'],
['Ga','Gallium',69.723,'post-transition metal'],['Ge','Germanium',72.63,'metalloid'],['As','Arsenic',74.922,'metalloid'],['Se','Selenium',78.971,'nonmetal'],['Br','Bromine',79.904,'halogen'],['Kr','Krypton',83.798,'noble gas'],['Rb','Rubidium',85.468,'alkali metal'],['Sr','Strontium',87.62,'alkaline earth'],['Y','Yttrium',88.906,'transition metal'],['Zr','Zirconium',91.224,'transition metal'],
['Nb','Niobium',92.906,'transition metal'],['Mo','Molybdenum',95.95,'transition metal'],['Tc','Technetium',98,'transition metal'],['Ru','Ruthenium',101.07,'transition metal'],['Rh','Rhodium',102.906,'transition metal'],['Pd','Palladium',106.42,'transition metal'],['Ag','Silver',107.868,'transition metal'],['Cd','Cadmium',112.414,'transition metal'],['In','Indium',114.818,'post-transition metal'],['Sn','Tin',118.71,'post-transition metal'],
['Sb','Antimony',121.76,'metalloid'],['Te','Tellurium',127.6,'metalloid'],['I','Iodine',126.904,'halogen'],['Xe','Xenon',131.293,'noble gas'],['Cs','Caesium',132.905,'alkali metal'],['Ba','Barium',137.327,'alkaline earth'],['La','Lanthanum',138.905,'lanthanoid'],['Ce','Cerium',140.116,'lanthanoid'],['Pr','Praseodymium',140.908,'lanthanoid'],['Nd','Neodymium',144.242,'lanthanoid'],
['Pm','Promethium',145,'lanthanoid'],['Sm','Samarium',150.36,'lanthanoid'],['Eu','Europium',151.964,'lanthanoid'],['Gd','Gadolinium',157.25,'lanthanoid'],['Tb','Terbium',158.925,'lanthanoid'],['Dy','Dysprosium',162.5,'lanthanoid'],['Ho','Holmium',164.93,'lanthanoid'],['Er','Erbium',167.259,'lanthanoid'],['Tm','Thulium',168.934,'lanthanoid'],['Yb','Ytterbium',173.045,'lanthanoid'],
['Lu','Lutetium',174.967,'lanthanoid'],['Hf','Hafnium',178.49,'transition metal'],['Ta','Tantalum',180.948,'transition metal'],['W','Tungsten',183.84,'transition metal'],['Re','Rhenium',186.207,'transition metal'],['Os','Osmium',190.23,'transition metal'],['Ir','Iridium',192.217,'transition metal'],['Pt','Platinum',195.084,'transition metal'],['Au','Gold',196.967,'transition metal'],['Hg','Mercury',200.592,'transition metal'],
['Tl','Thallium',204.38,'post-transition metal'],['Pb','Lead',207.2,'post-transition metal'],['Bi','Bismuth',208.98,'post-transition metal'],['Po','Polonium',209,'post-transition metal'],['At','Astatine',210,'halogen'],['Rn','Radon',222,'noble gas'],['Fr','Francium',223,'alkali metal'],['Ra','Radium',226,'alkaline earth'],['Ac','Actinium',227,'actinoid'],['Th','Thorium',232.038,'actinoid'],
['Pa','Protactinium',231.036,'actinoid'],['U','Uranium',238.029,'actinoid'],['Np','Neptunium',237,'actinoid'],['Pu','Plutonium',244,'actinoid'],['Am','Americium',243,'actinoid'],['Cm','Curium',247,'actinoid'],['Bk','Berkelium',247,'actinoid'],['Cf','Californium',251,'actinoid'],['Es','Einsteinium',252,'actinoid'],['Fm','Fermium',257,'actinoid'],
['Md','Mendelevium',258,'actinoid'],['No','Nobelium',259,'actinoid'],['Lr','Lawrencium',266,'actinoid'],['Rf','Rutherfordium',267,'transition metal'],['Db','Dubnium',268,'transition metal'],['Sg','Seaborgium',269,'transition metal'],['Bh','Bohrium',270,'transition metal'],['Hs','Hassium',277,'transition metal'],['Mt','Meitnerium',278,'unknown'],['Ds','Darmstadtium',281,'unknown'],
['Rg','Roentgenium',282,'unknown'],['Cn','Copernicium',285,'transition metal'],['Nh','Nihonium',286,'unknown'],['Fl','Flerovium',289,'unknown'],['Mc','Moscovium',290,'unknown'],['Lv','Livermorium',293,'unknown'],['Ts','Tennessine',294,'halogen'],['Og','Oganesson',294,'noble gas']
];
export const PERIODIC_ELEMENTS = ELEMENTS.map((e,i)=>({symbol:e[0],name:e[1],atomicNumber:i+1,atomicMass:e[2],category:e[3]}));

export function calculateMolarMass(formula: string) {
  const tokens=formula.match(/[A-Z][a-z]?|\d+|[()]/g);
  if(!tokens || tokens.join('')!==formula.replace(/\s/g,'')) return {valid:false,error:'Use a valid chemical formula such as H2O or Ca(OH)2.'};
  const masses=new Map(PERIODIC_ELEMENTS.map(e=>[e.symbol,e.atomicMass]));
  let index=0;
  const parseGroup=():Map<string,number>=>{
    const counts=new Map<string,number>();
    while(index<tokens.length && tokens[index]!==')'){
      if(tokens[index]==='('){index++;const inner=parseGroup();if(tokens[index]!==')')throw new Error('Unclosed parenthesis.');index++;const n=readCount();for(const [s,c] of inner)counts.set(s,(counts.get(s)||0)+c*n);}
      else {const symbol=tokens[index++];if(!masses.has(symbol))throw new Error('Unknown element: '+symbol);const n=readCount();counts.set(symbol,(counts.get(symbol)||0)+n);}
    }
    return counts;
  };
  const readCount=()=>{const n=tokens[index] && /^\d+$/.test(tokens[index])?Number(tokens[index++]):1;if(n<1||n>10000)throw new Error('Subscripts must be between 1 and 10000.');return n;};
  try{const counts=parseGroup();if(index!==tokens.length)throw new Error('Unexpected closing parenthesis.');const contributions=[...counts].map(([symbol,count])=>({symbol,count,atomicMass:masses.get(symbol)!,mass:count*masses.get(symbol)!}));return {valid:true,counts:Object.fromEntries(counts),contributions,total:contributions.reduce((s,x)=>s+x.mass,0)};}catch(e){return {valid:false,error:e instanceof Error?e.message:'Could not parse formula.'};}
}

function parseFormulaCounts(formula:string):Record<string,number>{
 const result=calculateMolarMass(formula);if(!result.valid||!('counts'in result))throw new Error(result.error||'Invalid formula.');return result.counts ?? {};
}
export function balanceChemicalEquation(input:string){
 const sides=input.split('->').length===2?input.split('->'):input.split('=');
 if(sides.length!==2)return {valid:false,error:'Use an equation with -> or = between reactants and products.'};
 try{
  const left=sides[0].split('+').map(x=>x.trim()).filter(Boolean),right=sides[1].split('+').map(x=>x.trim()).filter(Boolean);
  if(!left.length||!right.length||left.length+right.length>6)throw new Error('Enter 1–4 reactants and 1–4 products.');
  const formulas=[...left,...right].map(parseFormulaCounts);const elements=[...new Set(formulas.flatMap(x=>Object.keys(x)))];
  if(elements.length>8)throw new Error('This local balancing solver supports up to eight distinct elements.');
  const max=8;let solution:number[]|null=null;
  const search=(values:number[],idx:number)=>{
   if(solution)return;
   if(idx===values.length){if(values.every(v=>v>0)){const totals=elements.map(el=>formulas.reduce((sum,f,i)=>sum+(i<left.length?1:-1)*(f[el]||0)*values[i],0));if(totals.every(v=>v===0))solution=[...values];}return;}
   for(let n=1;n<=max&&!solution;n++){values[idx]=n;search(values,idx+1);}
  };
  search(new Array(formulas.length).fill(1),0);
  const foundSolution = solution as number[] | null;
  if(!foundSolution)throw new Error('No balance found with positive integer coefficients up to 8. The equation may need a more advanced method.');
  const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
  const divisor=foundSolution.reduce((g,n)=>gcd(g,n),0)||1;
  const coefficients=foundSolution.map(n=>n/divisor);
  const balanced=left.map((f,i)=>(coefficients[i]===1?'':coefficients[i]+' ')+f).join(' + ')+' → '+right.map((f,i)=>{const n=coefficients[left.length+i];return (n===1?'':n+' ')+f;}).join(' + ');
  return {valid:true,balanced,coefficients,elements:elements.map(el=>({element:el,left:formulas.slice(0,left.length).reduce((s,f,i)=>s+(f[el]||0)*coefficients[i],0),right:formulas.slice(left.length).reduce((s,f,i)=>s+(f[el]||0)*coefficients[left.length+i],0)}))};
 }catch(e){return {valid:false,error:e instanceof Error?e.message:'Could not balance equation.'};}
}

export const PHYSICS_FORMULAS=[
 {id:'speed',group:'Motion',label:'Speed',formula:'v = d / t',vars:['distance (m)','time (s)'],compute:(a:number,b:number)=>a/b,unit:'m/s'},
 {id:'distance',group:'Motion',label:'Distance',formula:'d = v × t',vars:['speed (m/s)','time (s)'],compute:(a:number,b:number)=>a*b,unit:'m'},
 {id:'acceleration',group:'Motion',label:'Acceleration',formula:'a = (v − u) / t',vars:['final velocity (m/s)','initial velocity (m/s)','time (s)'],compute:(a:number,b:number,c:number)=>(a-b)/c,unit:'m/s²'},
 {id:'force',group:'Force',label:'Force',formula:'F = m × a',vars:['mass (kg)','acceleration (m/s²)'],compute:(a:number,b:number)=>a*b,unit:'N'},
 {id:'work',group:'Energy',label:'Work',formula:'W = F × d',vars:['force (N)','distance (m)'],compute:(a:number,b:number)=>a*b,unit:'J'},
 {id:'kinetic',group:'Energy',label:'Kinetic Energy',formula:'KE = ½ × m × v²',vars:['mass (kg)','speed (m/s)'],compute:(a:number,b:number)=>0.5*a*b*b,unit:'J'},
 {id:'power',group:'Energy',label:'Power',formula:'P = W / t',vars:['work (J)','time (s)'],compute:(a:number,b:number)=>a/b,unit:'W'},
 {id:'momentum',group:'Momentum',label:'Momentum',formula:'p = m × v',vars:['mass (kg)','velocity (m/s)'],compute:(a:number,b:number)=>a*b,unit:'kg·m/s'},
 {id:'weight',group:'Gravity',label:'Weight',formula:'F = m × g',vars:['mass (kg)','g (m/s²)'],compute:(a:number,b:number)=>a*b,unit:'N'},
 {id:'frequency',group:'Waves',label:'Frequency',formula:'f = 1 / T',vars:['period (s)'],compute:(a:number)=>1/a,unit:'Hz'},
 {id:'ohm',group:'Electricity',label:'Ohm’s Law (Voltage)',formula:'V = I × R',vars:['current (A)','resistance (Ω)'],compute:(a:number,b:number)=>a*b,unit:'V'},
 {id:'charge',group:'Electricity',label:'Electric Charge',formula:'Q = I × t',vars:['current (A)','time (s)'],compute:(a:number,b:number)=>a*b,unit:'C'},
 {id:'wave',group:'Waves',label:'Wave Speed',formula:'v = f × λ',vars:['frequency (Hz)','wavelength (m)'],compute:(a:number,b:number)=>a*b,unit:'m/s'}
] as const;

export function calculatePhysics(formulaId:string, values:number[]){
 const item=PHYSICS_FORMULAS.find(f=>f.id===formulaId);if(!item)return {valid:false,error:'Choose a supported formula.'};
 if(values.length!==item.vars.length||values.some(v=>!Number.isFinite(v)))return {valid:false,error:'Enter a valid number for every input.'};
 const value=(item.compute as (...args:number[])=>number)(...values);if(!Number.isFinite(value))return {valid:false,error:'This calculation is undefined. Check for division by zero.'};
 return {valid:true,value,unit:item.unit,substitution:item.formula+' = '+values.join(' × ')};
}

export function evaluateGraphExpression(expression:string,x:number):number{
 const normalized=expression.replace(/\s/g,'').replace(/π/g,'pi');
 const tokens=normalized.match(/(?:\d+(?:\.\d*)?|\.\d+|[a-z]+|[()+\-*/^])/gi);
 if(!tokens||tokens.join('')!==normalized)throw new Error('Use x, numbers, pi, arithmetic, powers and sin/cos/tan/sqrt/ln/log/abs/exp functions.');
 let i=0;
 const primary=():number=>{const t=tokens[i++];if(t==='+')return primary();if(t==='-')return -primary();if(t==='('){const v=add();if(tokens[i++]!==')')throw new Error('Missing closing parenthesis.');return v;}if(t?.toLowerCase()==='x')return x;if(t?.toLowerCase()==='pi')return Math.PI;if(['sin','cos','tan','sqrt','ln','log','abs','exp'].includes(t?.toLowerCase()||'')){const fn=t.toLowerCase();if(tokens[i++]!=='(')throw new Error('Function requires parentheses.');const v=add();if(tokens[i++]!==')')throw new Error('Missing function parenthesis.');const out=fn==='sin'?Math.sin(v):fn==='cos'?Math.cos(v):fn==='tan'?Math.tan(v):fn==='sqrt'?Math.sqrt(v):fn==='ln'?Math.log(v):fn==='log'?Math.log10(v):fn==='abs'?Math.abs(v):Math.exp(v);return out;}const n=Number(t);if(!Number.isFinite(n))throw new Error('Invalid expression.');return n;};
 const power=():number=>{const v=primary();return tokens[i]==='^'?(i++,Math.pow(v,power())):v;};
 const multiply=():number=>{let v=power();while(tokens[i]==='*'||tokens[i]==='/'){const op=tokens[i++],r=power();v=op==='*'?v*r:v/r;}return v;};
 const add=():number=>{let v=multiply();while(tokens[i]==='+'||tokens[i]==='-'){const op=tokens[i++],r=multiply();v=op==='+'?v+r:v-r;}return v;};
 const value=add();if(i!==tokens.length||!Number.isFinite(value))throw new Error('Expression is invalid or outside the finite range.');return value;
}

export function solveLinearSystem(equations:string[]){
 const variables=['x','y','z'];
 if(equations.length<1||equations.length>3)return {valid:false,error:'Enter one to three linear equations.'};
 const parse=(source:string)=>{
  const sides=source.replace(/\s/g,'').split('=');
  if(sides.length!==2)throw new Error('Each equation must contain one equals sign.');
  const side=(expression:string)=>{
   const terms=expression.match(/[+-]?[^+-]+/g);
   if(!terms)throw new Error('Invalid equation.');
   const coefficients=[0,0,0];let constant=0;
   for(const raw of terms){
    const term=raw.replace(/\*/g,'');
    const variableIndex=variables.findIndex(variable=>new RegExp(variable,'i').test(term));
    if(variableIndex>=0){
     const variable=variables[variableIndex];
     const coefficientText=term.replace(new RegExp(variable,'i'),'');
     const coefficient=coefficientText===''||coefficientText==='+'?1:coefficientText==='-'?-1:Number(coefficientText);
     if(!Number.isFinite(coefficient))throw new Error('Use numeric coefficients only.');
     coefficients[variableIndex]+=coefficient;
    }else{
     const value=Number(term);
     if(!Number.isFinite(value))throw new Error('Use only x, y, z and numeric constants.');
     constant+=value;
    }
   }
   return {coefficients,constant};
  };
  const left=side(sides[0]);const right=side(sides[1]);
  return [...left.coefficients.map((value,index)=>value-right.coefficients[index]),right.constant-left.constant];
 };
 try{
  const rows=equations.map(parse);
  const variableCount=Math.max(...rows.map(row=>row.slice(0,3).reduce((last,value,index)=>Math.abs(value)>1e-12?index+1:last,0)));
  if(!variableCount||rows.some(row=>row.slice(variableCount,3).some(value=>Math.abs(value)>1e-12)))throw new Error('No variables found or unsupported variable ordering.');
  if(rows.length<variableCount)throw new Error('Enter at least as many equations as variables.');
  const matrix=rows.map(row=>[...row.slice(0,variableCount),row[3]]);
  let pivotRow=0;const pivotColumns:number[]=[];
  for(let column=0;column<variableCount&&pivotRow<matrix.length;column++){
   let bestRow=pivotRow;
   for(let row=pivotRow+1;row<matrix.length;row++)if(Math.abs(matrix[row][column])>Math.abs(matrix[bestRow][column]))bestRow=row;
   if(Math.abs(matrix[bestRow][column])<1e-10)continue;
   [matrix[pivotRow],matrix[bestRow]]=[matrix[bestRow],matrix[pivotRow]];
   const pivot=matrix[pivotRow][column];
   for(let j=column;j<=variableCount;j++)matrix[pivotRow][j]/=pivot;
   for(let row=0;row<matrix.length;row++){
    if(row===pivotRow)continue;
    const factor=matrix[row][column];
    for(let j=column;j<=variableCount;j++)matrix[row][j]-=factor*matrix[pivotRow][j];
   }
   pivotColumns.push(column);pivotRow++;
  }
  if(matrix.some(row=>row.slice(0,variableCount).every(value=>Math.abs(value)<1e-9)&&Math.abs(row[variableCount])>1e-9))return {valid:true,result:'No solution (inconsistent system).'};
  if(pivotColumns.length<variableCount)return {valid:true,result:'Infinitely many solutions (underdetermined system).'};
  const values=new Array(variableCount).fill(0);
  pivotColumns.forEach((column,row)=>{values[column]=matrix[row][variableCount];});
  return {valid:true,result:variables.slice(0,variableCount).map((variable,index)=>variable+' = '+Number(values[index].toPrecision(10))).join(', ')};
 }catch(error){return {valid:false,error:error instanceof Error?error.message:'Could not solve system.'};}
}
