import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLeetCodeItem, parseLeetCode } from './leetcode.autolog';

test('a numbered LeetCode title becomes a problem with link, pattern and default difficulty', () => {
  const f = parseLeetCode({ title: 'LeetCode #1299: Replace Elements With Greatest Element On Right Side', tools: 'DSA, Problem Solving, Array', project: 'LeetCode' })!;
  assert.equal(f.number, 1299);
  assert.equal(f.problem, '#1299 Replace Elements With Greatest Element On Right Side');
  assert.equal(f.link, 'https://leetcode.com/problems/replace-elements-with-greatest-element-on-right-side/');
  assert.equal(f.pattern, 'Array');
  assert.equal(f.difficulty, 'EASY');
});

test('difficulty words in the title, note or tags are used', () => {
  assert.equal(parseLeetCode({ title: 'Leetcode 42 - Trapping Rain Water', note: 'Hard one' })!.difficulty, 'HARD');
  assert.equal(parseLeetCode({ title: 'LeetCode #3. Longest Substring', tools: 'Medium, Sliding window' })!.pattern, 'Sliding window');
});

test('no problem number: only a LeetCode project makes the title a problem; a general task just counts as a LeetCode day', () => {
  assert.equal(parseLeetCode({ title: 'Leetcode DSA (Learn or Solve)' }), null);
  assert.equal(parseLeetCode({ title: 'Two Sum', project: 'LeetCode' })!.problem, 'Two Sum');
  assert.equal(isLeetCodeItem({ title: 'Leetcode DSA (Learn or Solve)' }), true);
  assert.equal(isLeetCodeItem({ title: 'Buy milk', tools: 'Python' }), false);
  assert.equal(isLeetCodeItem({ title: 'Two Sum', tools: 'leetcode, Array' }), true);
});
