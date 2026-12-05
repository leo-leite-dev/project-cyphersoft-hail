'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),{advance}=require('../servidor/alerts.cjs');
test('enqueue immediately and retry only after two minutes',()=>{const n=advance(null,'a','idle',0); a.equal(n.attempt,1);a.equal(advance(n,'a','idle',119999),n);a.equal(advance(n,'a','idle',120000).attempt,2);});
test('ack ends retries; new round starts again',()=>{const n=advance(advance(null,'a','idle',0),'a','idle',1,true);a.equal(advance(n,'a','idle',120001),n);a.equal(advance(n,'b','idle',120001).attempt,1);});
test('offline cannot retry; busy clears',()=>{const n=advance(null,'a','idle',0);a.equal(advance(n,'a','offline',120001),n);a.equal(advance(n,'a','busy',120001),undefined);});