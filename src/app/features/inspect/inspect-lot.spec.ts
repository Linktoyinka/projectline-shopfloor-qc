import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { InspectLot } from './inspect-lot';
import { AppStore } from '../../core/app.store';
import { poByEntry } from '../../core/sample-data';

describe('InspectLot', () => {
  let store: AppStore;
  let lotId: string;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [InspectLot], providers: [provideRouter([])] });
    store = TestBed.inject(AppStore);
    // A steel tube lot: wall thickness 0.120 ± 0.008 in, plus two yes/no checks.
    [{ id: lotId }] = store.receive(poByEntry(418)!, [{ LineNum: 0, quantity: 10, batchNumber: 'L-TEST-01' }]);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  async function render() {
    const fixture = TestBed.createComponent(InspectLot);
    fixture.componentRef.setInput('id', lotId);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const button = (text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!;
    const type = async (value: string) => {
      const input = el.querySelector('input[type=number]') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };
    const answerAll = async (yes: boolean) => {
      for (const group of el.querySelectorAll('mat-button-toggle-group')) {
        (group.querySelectorAll('button')[yes ? 0 : 1] as HTMLButtonElement).click();
      }
      await fixture.whenStable();
    };
    return { fixture, el, button, type, answerAll };
  }

  it('shows the checklist for the item with its spec', async () => {
    const { el } = await render();
    expect(el.querySelector('h1')!.textContent).toContain('Steel tube');
    expect(el.querySelectorAll('.check')).toHaveLength(3);
    expect(el.textContent).toContain('Spec 0.12 ± 0.008 in');
  });

  it('flags a measurement out of tolerance as you type', async () => {
    const { el, type } = await render();
    await type('0.121');
    expect(el.querySelector('.state')!.textContent).toContain('In tolerance');
    await type('0.135');
    expect(el.querySelector('.state')!.textContent).toContain('Out of tolerance');
  });

  it('only lets a lot pass once every check is good', async () => {
    const { button, type, answerAll } = await render();
    expect(button('Pass and release').disabled).toBe(true);
    await type('0.12');
    expect(button('Pass and release').disabled).toBe(true);
    await answerAll(true);
    expect(button('Pass and release').disabled).toBe(false);
  });

  it('releases the lot on pass and queues the SAP status change', async () => {
    const { button, type, answerAll } = await render();
    await type('0.118');
    await answerAll(true);
    button('Pass and release').click();
    expect(store.lot(lotId)!.status).toBe('released');
    expect(store.snapshot.jobs.at(-1)!.payload).toMatchObject({ Batch: 'L-TEST-01', Status: 'bdsStatus_Released' });
  });

  it('rejects with the failed checks as the note when none is written', async () => {
    const { button, type, answerAll } = await render();
    await type('0.2');
    await answerAll(true);
    expect(button('Pass and release').disabled).toBe(true);
    button('Reject').click();
    expect(store.lot(lotId)!.status).toBe('rejected');
    expect(store.inspections()[0].note).toBe('Wall or plate thickness');
  });

  it('needs a note before putting a lot on hold', async () => {
    const { button } = await render();
    button('Put on hold').click();
    expect(store.lot(lotId)!.status).toBe('pending');
  });
});
