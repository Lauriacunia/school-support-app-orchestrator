import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header class="border-b-[3px] border-ink bg-pastel-lilac">
      <div class="mx-auto flex max-w-5xl items-center px-5 py-4">
        <a routerLink="/" class="font-display inline-flex min-h-11 items-center text-3xl font-extrabold sm:text-4xl">
          Os Meus Trabalhos de Casa
        </a>
      </div>
    </header>
    <main class="mx-auto max-w-5xl px-5 py-8">
      <router-outlet />
    </main>
  `,
})
export class App {}
