import { describe, expect, it } from 'vitest';
import { Board } from '../../src/engine/board';
import { isInCheck } from '../../src/engine/moves';
import { BLACK, RED } from '../../src/engine/types';
import { targets } from './helpers';

const at = (fen: string) => Board.fromFen(`${fen} - - 0 1`);

describe('Mã', () => {
  it('đi đủ 8 hướng khi không bị cản', () => {
    expect(targets(at('3k5/9/9/9/9/4N4/9/9/9/4K4 w'), 4, 5)).toHaveLength(8);
  });
  it('bị cản chân ở phía trên thì mất đúng 2 nước phía trên', () => {
    const t = targets(at('3k5/9/9/9/4p4/4N4/9/9/9/4K4 w'), 4, 5);
    expect(t).toEqual(['2,4', '2,6', '3,7', '5,7', '6,4', '6,6']);
  });
  it('quân chéo không cản được chân Mã', () => {
    expect(targets(at('3k5/9/9/9/3p1p3/4N4/9/9/9/4K4 w'), 4, 5)).toHaveLength(8);
  });
  it('chân tính từ phía Mã: Mã bị cản không chiếu được Tướng', () => {
    // Mã (3,2) nhìn Tướng (4,0), chân ở (3,1)
    expect(isInCheck(at('4k4/9/3N5/9/9/9/9/9/9/3K5 b'), BLACK)).toBe(true);
    expect(isInCheck(at('4k4/3a5/3N5/9/9/9/9/9/9/3K5 b'), BLACK)).toBe(false);
    // Quân đứng cạnh Tướng, không phải chân Mã, thì vẫn bị chiếu
    expect(isInCheck(at('4k4/4a4/3N5/9/9/9/9/9/9/3K5 b'), BLACK)).toBe(true);
  });
});

describe('Tượng', () => {
  it('đi 2 ô chéo và không qua sông', () => {
    expect(targets(at('3k5/9/9/9/9/2B6/9/9/9/4K4 w'), 2, 5)).toEqual(['0,7', '4,7']);
    expect(targets(at('3k5/9/9/9/2b6/9/9/9/9/4K4 b'), 2, 4)).toEqual(['0,2', '4,2']);
  });
  it('bị chặn khi có quân ở giữa đường chéo', () => {
    expect(targets(at('3k5/9/9/9/9/2B6/3p5/9/9/4K4 w'), 2, 5)).toEqual(['0,7']);
  });
});

describe('Sĩ', () => {
  it('đi chéo 1 ô, không ra khỏi cung', () => {
    expect(targets(at('3k5/9/9/9/9/9/9/9/4A4/4K4 w'), 4, 8)).toEqual(['3,7', '3,9', '5,7', '5,9']);
    expect(targets(at('3k5/9/9/9/9/9/9/3A5/9/4K4 w'), 3, 7)).toEqual(['4,8']);
  });
});

describe('Pháo', () => {
  it('không ăn được quân đứng ngay trước mặt khi không có ngòi', () => {
    const t = targets(at('3k5/9/9/4p4/9/4C4/9/9/9/4K4 w'), 4, 5);
    expect(t).toContain('4,4');
    expect(t).not.toContain('4,3');
  });
  it('nhảy qua đúng một ngòi để ăn, ngòi phe nào cũng được', () => {
    expect(targets(at('3k5/4r4/9/4p4/9/4C4/9/9/9/4K4 w'), 4, 5)).toContain('4,1');
    expect(targets(at('3k5/4r4/9/4P4/9/4C4/9/9/9/4K4 w'), 4, 5)).toContain('4,1');
  });
  it('có hai ngòi thì không ăn được', () => {
    expect(targets(at('3k5/4r4/4p4/4p4/9/4C4/9/9/9/4K4 w'), 4, 5)).not.toContain('4,1');
  });
  it('không nhảy qua ngòi để đến ô trống, không ăn quân mình', () => {
    const t = targets(at('3k5/4P4/9/4p4/9/4C4/9/9/9/4K4 w'), 4, 5);
    expect(t).not.toContain('4,2');
    expect(t).not.toContain('4,1');
  });
});

describe('Tướng', () => {
  it('chỉ đi 1 ô ngang dọc trong cung', () => {
    expect(targets(at('4k4/4a4/9/9/9/9/9/9/9/3K5 w'), 3, 9)).toEqual(['3,8', '4,9']);
  });
  it('không được bước vào cột trống đối mặt Tướng kia', () => {
    expect(targets(at('4k4/9/9/9/9/9/9/9/9/3K5 w'), 3, 9)).toEqual(['3,8']);
  });
  it('quân duy nhất che giữa hai Tướng không được rời cột', () => {
    const t = targets(at('4k4/9/9/9/9/4C4/9/9/9/4K4 w'), 4, 5);
    expect(t.every((s) => s.startsWith('4,'))).toBe(true);
    expect(t).toHaveLength(7);
  });
});

describe('Tốt', () => {
  it('chưa qua sông chỉ tiến', () => {
    expect(targets(at('3k5/9/9/9/9/2P6/9/9/9/4K4 w'), 2, 5)).toEqual(['2,4']);
    expect(targets(at('3k5/9/9/9/2p6/9/9/9/9/4K4 b'), 2, 4)).toEqual(['2,5']);
  });
  it('qua sông đi ngang được, không lùi', () => {
    expect(targets(at('3k5/9/9/9/2P6/9/9/9/9/4K4 w'), 2, 4)).toEqual(['1,4', '2,3', '3,4']);
    expect(targets(at('3k5/9/9/9/9/2p6/9/9/9/4K4 b'), 2, 5)).toEqual(['1,5', '2,6', '3,5']);
  });
  it('ở hàng cuối chỉ còn đi ngang', () => {
    expect(targets(at('P2k5/9/9/9/9/9/9/9/9/4K4 w'), 0, 0)).toEqual(['1,0']);
  });
  it('Tốt chiếu từ trước mặt và hai bên, không chiếu từ sau lưng', () => {
    expect(isInCheck(at('9/3kP4/9/9/9/9/9/9/9/5K3 b'), BLACK)).toBe(true);
    expect(isInCheck(at('9/3k5/3P5/9/9/9/9/9/9/5K3 b'), BLACK)).toBe(true);
    expect(isInCheck(at('3P5/3k5/9/9/9/9/9/9/9/5K3 b'), BLACK)).toBe(false);
    expect(isInCheck(at('3k5/9/9/9/9/9/9/9/5p3/5K3 w'), RED)).toBe(true);
  });
});

describe('Đang bị chiếu', () => {
  it('chỉ được đi nước giải chiếu', () => {
    // Xe Đen chiếu dọc cột 4; Xe Đỏ chỉ được về che hoặc ăn
    expect(targets(at('3kr4/9/9/9/9/R8/9/9/9/4K4 w'), 0, 5)).toEqual(['4,5']);
  });
});
