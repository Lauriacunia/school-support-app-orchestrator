import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="flex min-h-screen flex-col">
      <header class="border-b-[3px] border-ink bg-pastel-lilac">
        <div class="mx-auto flex max-w-5xl items-center px-5 py-4">
          <a
            routerLink="/"
            class="font-display inline-flex min-h-11 items-center text-3xl font-extrabold sm:text-4xl"
          >
            Os Meus Trabalhos de Casa
          </a>
        </div>
      </header>
      <main class="mx-auto w-full max-w-5xl flex-1 px-5 py-8">
        <router-outlet />
      </main>
      <footer class="border-t-[3px] border-ink bg-paper">
        <div class="mx-auto max-w-5xl px-5 py-6 text-center text-base">
          <section aria-labelledby="footer-disclaimer-title">
            <h2 id="footer-disclaimer-title" class="font-display text-lg">Aviso</h2>
            <p class="mt-2">
              Este site foi criado sem fins lucrativos, com o único objetivo de ajudar as famílias
              portuguesas a acompanhar o processo de aprendizagem das suas crianças.
            </p>
            <p class="mt-2">
              Os conteúdos são gerados com inteligência artificial (IA) a partir do material
              educativo e podem conter erros. Em caso de dúvida, consulte a bibliografia oficial.
            </p>
          </section>
          <p class="mt-4 flex flex-wrap items-center justify-center gap-x-4">
            <span>Este site foi desenvolvido por:</span>
            <a
              href="https://www.linkedin.com/in/lauriacunia"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-11 items-center font-bold underline underline-offset-4"
              >LinkedIn<span class="sr-only"> (abre num novo separador)</span></a
            >
            <a
              href="https://github.com/Lauriacunia"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-11 items-center font-bold underline underline-offset-4"
              >GitHub<span class="sr-only"> (abre num novo separador)</span></a
            >
          </p>
        </div>
      </footer>
    </div>
  `,
})
export class App {}
