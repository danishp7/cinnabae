import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Backdrop } from './shared/ui/backdrop/backdrop';
import { Loader } from './shared/ui/loader/loader';

@Component({
  selector: 'cb-root',
  imports: [RouterOutlet, Backdrop, Loader],
  template: '<cb-backdrop /><router-outlet /><cb-loader />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {}
