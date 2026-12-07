import { stageOf } from './track-page';

describe('stageOf', () => {
  it('walks the tray as the order moves', () => {
    expect(stageOf({ status: 'pending', mode: 'delivery' })).toMatchObject({ step: 1, label: 'Order received' });
    expect(stageOf({ status: 'confirmed', mode: 'delivery' })).toMatchObject({ step: 2 });
    expect(stageOf({ status: 'packed', mode: 'delivery' })).toMatchObject({ step: 3 });
    expect(stageOf({ status: 'out', mode: 'delivery' })).toMatchObject({ step: 4, label: 'Off for delivery' });
    expect(stageOf({ status: 'delivered', mode: 'pickup' })).toMatchObject({ step: 4, label: 'Delivered' });
  });
  it('words pickup differently and has no stage for cancelled or rejected', () => {
    expect(stageOf({ status: 'out', mode: 'pickup' })?.label).toBe('Ready for pickup');
    expect(stageOf({ status: 'cancelled', mode: 'delivery' })).toBeNull();
    expect(stageOf({ status: 'rejected', mode: 'delivery' })).toBeNull();
  });
});
