import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, FileText, PlayCircle, Search, Clock, LogIn } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type Category = 'الكل' | 'الحديث' | 'العقيدة' | 'الفقه' | 'السيرة';
type Kind = 'book' | 'article' | 'video';

interface Item {
  id: string;
  kind: Kind;
  title: string;
  author: string;
  category: Exclude<Category, 'الكل'>;
  summary: string;
  meta: string;
}

const CATEGORIES: Category[] = ['الكل', 'الحديث', 'العقيدة', 'الفقه', 'السيرة'];

const ITEMS: Item[] = [
  { id: 'b1', kind: 'book', title: 'رياض الصالحين', author: 'الإمام النووي', category: 'الحديث', meta: '٧٠٠ صفحة', summary: 'مختارات من الأحاديث النبوية مرتبة على الأبواب في الأخلاق والآداب والعبادات والترغيب والترهيب.' },
  { id: 'b2', kind: 'book', title: 'الأربعون النووية', author: 'الإمام النووي', category: 'الحديث', meta: '٦٠ صفحة', summary: 'اثنان وأربعون حديثاً جامعاً لأصول الدين وقواعده، يحفظها طلاب العلم في أول طريقهم.' },
  { id: 'b3', kind: 'book', title: 'كتاب التوحيد', author: 'الشيخ محمد بن عبد الوهاب', category: 'العقيدة', meta: '١٢٠ صفحة', summary: 'كتاب مختصر في بيان حق الله على العباد وأنواع التوحيد وما يضاده من الشرك.' },
  { id: 'b4', kind: 'book', title: 'لمعة الاعتقاد', author: 'ابن قدامة المقدسي', category: 'العقيدة', meta: '٨٠ صفحة', summary: 'رسالة موجزة في عقيدة أهل السنة والجماعة في الأسماء والصفات والقدر والإيمان.' },
  { id: 'b5', kind: 'book', title: 'بلوغ المرام', author: 'ابن حجر العسقلاني', category: 'الفقه', meta: '٤٥٠ صفحة', summary: 'جمع فيه الحافظ أحاديث الأحكام مرتبة على أبواب الفقه مع بيان من أخرجها ودرجتها.' },
  { id: 'b6', kind: 'book', title: 'الرحيق المختوم', author: 'صفي الرحمن المباركفوري', category: 'السيرة', meta: '٥٠٠ صفحة', summary: 'بحث في السيرة النبوية على صاحبها أفضل الصلاة والسلام، وحائز على جائزة رابطة العالم الإسلامي.' },

  { id: 'a1', kind: 'article', title: 'مكانة السنة النبوية في التشريع', author: 'هيئة التحرير', category: 'الحديث', meta: '٦ دقائق قراءة', summary: 'السنة هي المصدر الثاني للتشريع، وهي مبينة للقرآن ومفصلة لمجمله. نستعرض في هذا المقال أدلة حجيتها من الكتاب وإجماع الصحابة.' },
  { id: 'a2', kind: 'article', title: 'كيف نتعامل مع الاختلاف بين أهل العلم؟', author: 'هيئة التحرير', category: 'الفقه', meta: '٨ دقائق قراءة', summary: 'الاختلاف السائغ سنة ماضية، وله آداب وضوابط تحفظ الأخوة وتصون العلم من التعصب والهوى.' },
  { id: 'a3', kind: 'article', title: 'منهج السلف في تلقي العقيدة', author: 'هيئة التحرير', category: 'العقيدة', meta: '٧ دقائق قراءة', summary: 'تقوم عقيدة أهل السنة على الكتاب والسنة بفهم الصحابة، ويبين المقال أصول هذا المنهج وثمراته.' },
  { id: 'a4', kind: 'article', title: 'دروس من هجرة النبي ﷺ', author: 'هيئة التحرير', category: 'السيرة', meta: '٥ دقائق قراءة', summary: 'وقفات مع التوكل والأخذ بالأسباب والصحبة الصادقة في رحلة الهجرة المباركة.' },

  { id: 'v1', kind: 'video', title: 'شرح الأربعين النووية - الحديث الأول', author: 'مجلس علمي', category: 'الحديث', meta: '٤٢ دقيقة', summary: 'شرح حديث «إنما الأعمال بالنيات» وبيان أهمية الإخلاص وتصحيح النية.' },
  { id: 'v2', kind: 'video', title: 'شرح كتاب التوحيد - الدرس الأول', author: 'مجلس علمي', category: 'العقيدة', meta: '٥٥ دقيقة', summary: 'مقدمة في فضل التوحيد وأنه الغاية التي خلق الله الخلق لأجلها.' },
  { id: 'v3', kind: 'video', title: 'أحكام الطهارة من بلوغ المرام', author: 'مجلس علمي', category: 'الفقه', meta: '٣٨ دقيقة', summary: 'شرح باب المياه وأحكام الطهارة مع الأدلة وأقوال أهل العلم.' },
];

const kindLabel: Record<Kind, string> = { book: 'كتاب', article: 'مقال', video: 'مرئي' };

const BookCover: React.FC<{ item: Item }> = ({ item }) => (
  <div className="relative flex aspect-[3/4] flex-col justify-between overflow-hidden rounded-md bg-accent p-4 text-accent-foreground shadow-elevated transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:transition-none">
    <div className="absolute inset-2 rounded-sm border border-gold/60" aria-hidden />
    <div className="relative mt-3 text-center">
      <div className="mx-auto mb-3 h-px w-8 bg-gold" />
      <h3 className="font-display text-xl font-bold leading-snug">{item.title}</h3>
    </div>
    <p className="relative mb-2 text-center text-xs text-accent-foreground/80">{item.author}</p>
  </div>
);

const Empty: React.FC = () => (
  <p className="rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center text-muted-foreground">
    لا توجد نتائج مطابقة. جرّب كلمة أخرى أو تصنيفاً مختلفاً.
  </p>
);

const UV_Home: React.FC = () => {
  const [category, setCategory] = useState<Category>('الكل');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Item | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim();
    return ITEMS.filter(
      (i) =>
        (category === 'الكل' || i.category === category) &&
        (!q || i.title.includes(q) || i.author.includes(q) || i.summary.includes(q)),
    );
  }, [category, query]);

  const books = filtered.filter((i) => i.kind === 'book');
  const articles = filtered.filter((i) => i.kind === 'article');
  const videos = filtered.filter((i) => i.kind === 'video');

  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div dir="rtl" className="min-h-screen bg-background font-body text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <BookOpen className="h-5 w-5" />
            </span>
            <span className="font-display text-xl font-bold">أهل الحديث والسنة</span>
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium md:flex">
            <button onClick={() => scrollTo('library')} className="hover:text-accent">المكتبة</button>
            <button onClick={() => scrollTo('articles')} className="hover:text-accent">المقالات</button>
            <button onClick={() => scrollTo('videos')} className="hover:text-accent">المرئيات</button>
          </nav>
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:border-accent hover:text-accent"
          >
            <LogIn className="h-4 w-4" />
            دخول
          </Link>
        </div>
      </header>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <p className="mb-4 text-sm font-semibold text-accent">مكتبة • مقالات • مرئيات</p>
          <h1 className="max-w-3xl font-display text-4xl font-bold leading-[1.35] sm:text-6xl">
            علمٌ نافع على فهم السلف الصالح
          </h1>
          <blockquote className="mt-6 max-w-2xl border-s-2 border-gold ps-4 text-lg leading-relaxed text-muted-foreground">
            «مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ»
            <span className="mt-1 block text-sm">رواه مسلم</span>
          </blockquote>

          <div className="mt-8 flex max-w-xl items-center gap-2 rounded-lg border border-border bg-background px-3 shadow-sm focus-within:border-accent">
            <Search className="h-5 w-5 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث عن كتاب أو مقال أو مؤلف..."
              aria-label="بحث"
              className="w-full bg-transparent py-3 text-base outline-none placeholder:text-muted-foreground"
            />
            {query && (
              <button onClick={() => setQuery('')} className="shrink-0 text-sm text-accent">مسح</button>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2" role="tablist" aria-label="التصنيفات">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                role="tab"
                aria-selected={category === c}
                onClick={() => setCategory(c)}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                  category === c
                    ? 'border-accent bg-accent text-accent-foreground'
                    : 'border-border bg-background hover:border-accent'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-14 sm:px-6">
        <section id="library" className="scroll-mt-20">
          <div className="mb-6 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-accent" />
            <h2 className="font-display text-3xl font-bold">المكتبة</h2>
          </div>
          {books.length === 0 ? (
            <Empty />
          ) : (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
              {books.map((b) => (
                <button key={b.id} onClick={() => setSelected(b)} className="group text-start">
                  <BookCover item={b} />
                  <p className="mt-3 text-sm font-semibold">{b.title}</p>
                  <p className="text-xs text-muted-foreground">{b.author}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section id="articles" className="scroll-mt-20">
          <div className="mb-6 flex items-center gap-2">
            <FileText className="h-5 w-5 text-accent" />
            <h2 className="font-display text-3xl font-bold">المقالات</h2>
          </div>
          {articles.length === 0 ? (
            <Empty />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
              {articles.map((a) => (
                <li key={a.id}>
                  <button
                    onClick={() => setSelected(a)}
                    className="flex w-full flex-col gap-1 px-5 py-5 text-start transition-colors hover:bg-muted/60"
                  >
                    <span className="flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="rounded bg-muted px-2 py-0.5 text-foreground">{a.category}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{a.meta}</span>
                    </span>
                    <span className="font-display text-2xl font-bold">{a.title}</span>
                    <span className="line-clamp-2 text-muted-foreground">{a.summary}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section id="videos" className="scroll-mt-20">
          <div className="mb-6 flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-accent" />
            <h2 className="font-display text-3xl font-bold">المرئيات</h2>
          </div>
          {videos.length === 0 ? (
            <Empty />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((v) => (
                <button key={v.id} onClick={() => setSelected(v)} className="group text-start">
                  <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-primary text-primary-foreground">
                    <PlayCircle className="h-14 w-14 text-gold transition-transform group-hover:scale-110 motion-reduce:transition-none" />
                    <span className="absolute bottom-2 end-2 rounded bg-black/60 px-2 py-0.5 text-xs">{v.meta}</span>
                  </div>
                  <p className="mt-3 font-semibold">{v.title}</p>
                  <p className="text-sm text-muted-foreground">{v.category}</p>
                </button>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-border bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-8 text-sm sm:flex-row sm:px-6">
          <span className="font-display text-lg font-bold">أهل الحديث والسنة</span>
          <span className="text-primary-foreground/70">نشر العلم النافع بفهم السلف الصالح</span>
        </div>
      </footer>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent dir="rtl" className="text-start">
          {selected && (
            <DialogHeader className="text-start sm:text-start">
              <p className="text-xs font-semibold text-accent">
                {kindLabel[selected.kind]} • {selected.category}
              </p>
              <DialogTitle className="font-display text-2xl">{selected.title}</DialogTitle>
              <DialogDescription className="text-sm">
                {selected.author} • {selected.meta}
              </DialogDescription>
              <p className="pt-2 leading-relaxed text-foreground">{selected.summary}</p>
            </DialogHeader>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UV_Home;
