/** Non-quantitative idioms and explicit missing-value disclaimers are not measurements.
 * All remaining numerals stay forbidden; numbers are rendered from cited facts only.
 */
const NON_QUANTITATIVE = /进一步|统一|单一|一般|一致|一定|唯一|同一|一并|一起|一律|一旦|逐一|这一|那一|某一|另一|每一|之一|一方面|另一方面|不可视为零|不能视为零|不应视为零|不得视为零|不等于零|不按零处理|未按零处理|未将缺失值置零/g;
export function unverifiedNumerals(text) {
 if(typeof text!=='string')return [];
 return [...new Set(text.replace(NON_QUANTITATIVE,'').match(/\d|[%％]|[零〇一二三四五六七八九十百千万亿两]/g)??[])];
}
export const hasUnverifiedNumericText=text=>unverifiedNumerals(text).length>0;
