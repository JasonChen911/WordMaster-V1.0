const iconKeys = new Map([
  ['高中', 'high-school'], ['高考英语', 'high-school'], ['gaokao', 'high-school'],
  ['四级', 'cet4'], ['cet4', 'cet4'], ['cet4四级', 'cet4'],
  ['六级', 'cet6'], ['cet6', 'cet6'], ['cet6六级', 'cet6'],
  ['考研', 'postgrad'],
  ['托福', 'toefl'], ['toefl', 'toefl'], ['toefl托福', 'toefl'],
  ['雅思', 'ielts'], ['ielts', 'ielts'], ['ielts雅思', 'ielts'],
])

function normalize(value = '') {
  return (value ?? '').toLowerCase().trim()
    .replace(/^\d+\s+/, '')
    .replace(/\.txt$/, '')
    .replace(/\s+|-/g, '')
    .replace(/(?:乱序|词汇)$/, '')
}

export function getWordbookIconKey({ file_name, book_name }) {
  return iconKeys.get(normalize(file_name)) ?? iconKeys.get(normalize(book_name))
}
