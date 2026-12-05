'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const {activeOwners}=require('../servidor/owners.cts');
test('Infinity appears independently of Normandy, which requires a busy session',()=>{
  assert.deepEqual(activeOwners('idle',{until:200},100),['Infinity']);
  assert.deepEqual(activeOwners('busy',null,100),['Normandy']);
  assert.deepEqual(activeOwners('busy',{until:200},100),['Infinity','Normandy']);
  assert.deepEqual(activeOwners('offline',{until:100},100),[]);
});
const {groupProgress}=require('../servidor/owners.cts');
const e=(at,kind)=>({at,kind,message:'Etapa '+at});
test('keeps only the current round visible and archives older rounds in full',()=>{
  const first=[e(1,'start'),...Array.from({length:15},(_,i)=>e(i+2,'step')),e(17,'done')];
  const next=[e(18,'start'),e(19,'step'),e(20,'done')];
  assert.deepEqual(groupProgress({events:[...first,...next,e(21,'start')]}),{current:[e(21,'start')],history:[first,next]});
});
test('retains legacy history and ignores invalid events',()=>{
  const legacy=[e(1,'step'),e(2,'done')];
  assert.deepEqual(groupProgress({events:[...legacy,{kind:'unknown'},e(3,'start')]}),{current:[e(3,'start')],history:[legacy]});
  assert.deepEqual(groupProgress(),{current:[],history:[]});
});