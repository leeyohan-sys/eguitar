/**
 * 《기타 애드립의 공식》 연습 블록 (중급자 기준)
 * 날짜와 상관없이 하루에 몇 개든 원하는 만큼 한다.
 * 마스터해도 다음 블록으로 자동으로 넘기지 않고 표시만 남긴다.
 * page는 인쇄된 쪽수, group·key는 그 블록에서 쓰는 백킹트랙.
 */

/** 장의 릭을 한꺼번에 익히는 블록 + 책의 예제마다 블록 하나. examples = [책 쪽, 키, 제목] */
function chapterBlocks(chapterId, lickPage, lickCount, group, examples, oneChord = 'C1') {
  return [
    { chapterId, page: lickPage, title: `릭 1–${lickCount}번 익히기`, group: oneChord },
    ...examples.map(([page, key, title]) => ({ chapterId, page, key, title: `${key}키 ${title}`, group })),
  ]
}

/** 종합연습곡은 한 곡이 블록 하나 (pageEnd: 악보가 두 쪽일 때 마지막 쪽) */
function etudeBlock(chapterId, no, page, pageEnd) {
  return { chapterId, page, pageEnd, title: `종합연습곡 ${no}`, group: `BT04-${no}` }
}

export const PLAN = [
  ...chapterBlocks('ch3', 36, 10, 'BT01', [
    [37, 'C', '예제 1 (릭 1번)'],
    [37, 'C', '예제 2 (릭 6번)'],
    [37, 'C', '예제 3 (릭 10번)'],
    [39, 'G', '예제 1 (릭 4번)'],
    [39, 'A', '예제 2 (릭 3·6번)'],
    [39, 'D', '예제 3 (릭 2·8·9번)'],
    [39, 'E', '예제 4 (릭 3·4·5·7번)'],
  ]),
  ...chapterBlocks('ch4', 42, 10, 'BT01', [
    [43, 'C', '예제 1 (릭 1번)'],
    [43, 'C', '예제 2 (릭 4번)'],
    [43, 'C', '예제 3 (릭 10번)'],
    [45, 'G', '예제 1 (릭 2번)'],
    [45, 'A', '예제 2 (릭 4·6번)'],
    [45, 'D', '예제 3 (릭 7·8·9번)'],
    [45, 'E', '예제 4 (릭 3·5·6·10번)'],
  ]),
  etudeBlock('ch5', 1, 48),
  etudeBlock('ch5', 2, 49),
  ...chapterBlocks('ch6', 56, 6, 'BT02', [
    [57, 'C', '예제 (릭 1·2·3·6번)'],
    [58, 'G', '예제 (릭 2·3·4·5번)'],
  ]),
  ...chapterBlocks('ch7', 62, 6, 'BT02', [
    [63, 'C', '예제 (릭 1·3·4·6번)'],
    [64, 'D', '예제 (릭 1·3·4·5번)'],
  ]),
  ...chapterBlocks('ch8', 68, 6, 'BT02', [
    [69, 'C', '예제 (릭 1·2·3·4번)'],
    [70, 'A', '예제 (릭 1·3·5·6번)'],
  ]),
  ...chapterBlocks('ch9', 75, 6, 'BT02', [
    [76, 'C', '예제 (릭 1·2·5·6번)'],
    [77, 'G', '예제 (릭 2·3·4·6번)'],
  ]),
  ...chapterBlocks('ch10', 81, 6, 'BT02', [
    [82, 'C', '예제 (릭 1·2·3·4번)'],
    [83, 'E', '예제 (릭 2·4·5·6번)'],
  ]),
  ...chapterBlocks('ch11', 87, 10, 'BT02', [
    [88, 'C', '예제 (릭 1·2·3·8번)'],
    [89, 'G', '예제 (릭 2·5·6·10번)'],
  ]),
  ...chapterBlocks('minor', 94, 9, 'BT03', [
    [95, 'C', '예제 (마이너 릭 1·5번)'],
    [96, 'G', '예제 (마이너 릭 3·4번)'],
  ], 'Cm1'),
  etudeBlock('ch12', 3, 98, 99),
  etudeBlock('ch12', 4, 100, 101),
].map((d, i) => ({
  key: 'C',
  ...d,
  no: i + 1,
  // 마스터 표시는 블록 번호가 아니라 이 id로 저장한다 (구성을 바꿔도 표시가 밀리지 않도록)
  id: `${d.chapterId}:${d.title}`,
}))
