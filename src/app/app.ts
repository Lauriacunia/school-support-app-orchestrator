import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    <header class="border-b-[3px] border-ink bg-pastel-lilac">
      <div class="mx-auto flex max-w-5xl items-center px-5 py-4">
        <h1 class="text-3xl sm:text-4xl">Os Meus Trabalhos de Casa</h1>
      </div>
    </header>
    <main class="mx-auto max-w-5xl px-5 py-8">
      <router-outlet />
    </main>
  `,
})
export class App {}
