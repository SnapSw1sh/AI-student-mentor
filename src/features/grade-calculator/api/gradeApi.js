import { httpClient } from '../../../shared/api/httpClient';
import { parseGrade, parseTarget } from '../lib/gradeMath';
import { readGradeTemplate } from '../lib/templateShape';

const scoresUrl = (id) => `/api/grades/scores/${id}`;
const scoreText = (value) => typeof value === 'number' || typeof value === 'string' ? String(value) : '';

export function projectScores(scores, components) {
  return Object.fromEntries(components.map(({ key, items }) => {
    const value = scores[key];
    return [key, items
      ? Array.from({ length: items.count }, (_, i) => Array.isArray(value) ? scoreText(value[i]) : '')
      : scoreText(value)];
  }));
}

export function readScores({ scores, target }, components) {
  return {
    scores: projectScores(scores, components),
    target: scoreText(target),
  };
}

export function writeScores({ scores, target }, components) {
  return {
    scores: Object.fromEntries(Object.entries(projectScores(scores, components)).map(([key, value]) =>
      [key, Array.isArray(value) ? value.map(parseGrade) : parseGrade(value)],
    )),
    target: parseTarget(target),
  };
}

export const gradeApi = {
  async loadSubjects(course, programId, options) {
    const query = new URLSearchParams({ course });
    if (programId) query.set('program_id', programId);
    return (await httpClient.get(`/api/grades/templates?${query}`, options)).map((item) => readGradeTemplate(item));
  },
  loadScores: (id, options) => httpClient.get(scoresUrl(id), options),
  saveScores: (id, data, options) => httpClient.put(scoresUrl(id), data, options),
};
