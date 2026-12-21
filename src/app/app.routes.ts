import { Routes } from '@angular/router';
import { Home } from './home/home';
import { QuizPlaceholder } from './quiz/quiz-placeholder';
import { WeekDetail } from './week/week-detail';

export const routes: Routes = [
  { path: '', component: Home, title: 'Os Meus Trabalhos de Casa' },
  // The title of the week page is set by the component, once the week is loaded.
  { path: 'semanas/:weekId', component: WeekDetail },
  { path: 'semanas/:weekId/brincar/:activityId', component: QuizPlaceholder, title: 'Em breve!' },
  { path: '**', redirectTo: '' },
];
