import { describe, expect, it } from 'vitest';
import { balanceChemicalEquation, calculateMolarMass, calculatePhysics, matrixOperation, PERIODIC_ELEMENTS, solveLinearEquation, solveLinearSystem, solveQuadratic, evaluateGraphExpression } from '../services/education/scienceMathService';

describe('Education Batch D science and mathematics engines',()=>{
 it('solves supported linear equations and identifies inconsistent/identity cases',()=>{
  expect(solveLinearEquation('2x + 3 = 11').result).toBe('x = 4');
  expect(solveLinearEquation('x + 1 = x + 2').result).toContain('No solution');
  expect(solveLinearEquation('2x = 2x').result).toContain('Infinitely many');
 });
 it('solves 2x2 and 3x3 linear systems and evaluates safe graph expressions',()=>{ expect(solveLinearSystem(['x + y = 5','x - y = 1']).result).toBe('x = 3, y = 2'); expect(solveLinearSystem(['x + y + z = 6','x + y = 4','x - y = 0']).result).toBe('x = 2, y = 2, z = 2'); expect(solveLinearSystem(['x + y = 5','x + y = 6']).result).toContain('No solution'); expect(solveLinearSystem(['x + y = 5','2x + 2y = 10']).result).toContain('Infinitely many'); expect(evaluateGraphExpression('sin(pi/2)+x^2',2)).toBeCloseTo(5); });
 it('solves quadratic equations including complex roots and rejects a=0',()=>{
  expect(solveQuadratic(1,-3,2).roots).toEqual([2,1]);
  expect(solveQuadratic(1,0,1).nature).toContain('complex');
  expect(solveQuadratic(0,2,1).valid).toBe(false);
 });
 it('performs matrix arithmetic, transpose, determinant and inverse',()=>{
  expect(matrixOperation([[1,2],[3,4]],[[5,6],[7,8]],'multiply')).toEqual([[19,22],[43,50]]);
  expect(matrixOperation([[1,2],[3,4]],null,'determinant')).toBe(-2);
  expect(matrixOperation([[1,2],[3,4]],null,'transpose')).toEqual([[1,3],[2,4]]);
  expect(()=>matrixOperation([[1,2],[2,4]],null,'inverse')).toThrow(/singular/i);
 });
 it('parses grouped chemical formulas and calculates molar mass',()=>{
  const water=calculateMolarMass('H2O');expect(water.valid).toBe(true);
  if(water.valid&&'total'in water)expect(water.total).toBeCloseTo(18.015,2);
  const calcium=calculateMolarMass('Ca(OH)2');expect(calcium.valid).toBe(true);
  expect(calculateMolarMass('Xx2').valid).toBe(false);
 });
 it('balances common equations and verifies element conservation',()=>{
  const result=balanceChemicalEquation('H2 + O2 -> H2O');
  expect(result.valid).toBe(true);
  if(result.valid&&'elements'in result&&result.elements)expect(result.elements.every(e=>e.left===e.right)).toBe(true);
 });
 it('contains 118 elements and calculates physics formulas with units',()=>{
  expect(PERIODIC_ELEMENTS).toHaveLength(118);
  const speed=calculatePhysics('speed',[100,20]);
  expect(speed).toMatchObject({valid:true,value:5,unit:'m/s'});
  if(speed.valid&&'substitution'in speed){
   expect(speed.substitution).toContain('v = d / t');
   expect(speed.substitution).toContain('distance (m) = 100');
  }
  expect(calculatePhysics('speed',[100,0]).valid).toBe(false);
 });
});
