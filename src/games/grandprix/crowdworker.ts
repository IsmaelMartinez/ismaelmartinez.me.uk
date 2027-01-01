/** Makes the recordings of the crowd beside the page, and sends each as soon as it is done. */
import { recording, TAKES, type Take } from './crowdsound';

const post = self.postMessage.bind(self) as (message: unknown, send: Transferable[]) => void;
for (const take of Object.keys(TAKES) as Take[]) {
  const work = recording(take);
  let q = work.next();
  while (!q.done) q = work.next();
  post([take, q.value], [q.value.buffer]);
}
