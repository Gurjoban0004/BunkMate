process.env.ENCRYPTION_SECRET = 'test'.repeat(10);
const { parseRegisterHTML } = require('../erp-calendar');
const html = mark => '<th>Math (MAT111)</th><tr id="subject_20"><td id="subject_20_2026_12_24_1">' + mark + '</td><td class="total_20">1/1</td></tr>';
test.each(['','?', 'cancelled'])('unknown mark %s cannot become a presence', mark => {
    expect(() => parseRegisterHTML(html(mark))).toThrow();
});
test('mismatched headers and dates stop import', () => {
    expect(() => parseRegisterHTML('<th>Lab (MAT112)</th>'+html('1'))).toThrow();
    expect(() => parseRegisterHTML(html('P').replace('12_24','02_31'))).toThrow();
});
