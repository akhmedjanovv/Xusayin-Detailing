'use client';
// Mashina rasmlari manbalari: Wikimedia Commons fotolari, muallif va litsenziya (CC BY / BY-SA talabi).
import { ExternalLink } from 'lucide-react';
import { Page } from '@/components/nav';
import { CarPhoto } from '@/components/ui/car';
import { Group, Row, SectionTitle } from '@/components/ui/base';
import { openLink } from '@/lib/client/tg';
import { CAR_PHOTO_CREDITS } from '@/lib/shared/carPhotoCredits';

export default function PhotoCreditsScreen() {
  const items = [...CAR_PHOTO_CREDITS].sort((a, b) => a.models[0].localeCompare(b.models[0]));
  const licenses = [...new Map(items.filter((c) => c.licenseUrl).map((c) => [c.license, c.licenseUrl])).entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  );
  return (
    <Page title="Rasmlar manbalari">
      <p className="px-1 text-[13.5px] leading-relaxed text-muted">
        Ilovadagi mashina rasmlari Wikimedia Commons&apos;dagi erkin litsenziyali fotolardan olingan. Rasmlar qayta ishlangan: foni olib
        tashlangan, kesilgan va kichraytirilgan, ayrimlari ko&apos;zgudagidek teskari o&apos;girilgan. O&apos;zgartirilgan rasmlar ham asl
        fotoning litsenziyasi asosida tarqatiladi. Qatorni bossangiz, asl foto sahifasi ochiladi.
      </p>
      <Group className="mt-4">
        {items.map((c) => (
          <Row
            key={c.file}
            media={<CarPhoto model={c.models[0]} className="h-9 w-[72px]" />}
            title={c.models.join(', ')}
            subtitle={`Foto: ${c.author || "Noma'lum muallif"} · ${c.license}`}
            right={<ExternalLink className="size-4 shrink-0 text-faint" />}
            chevron={false}
            onClick={() => openLink(c.source)}
          />
        ))}
      </Group>
      {licenses.length > 0 && (
        <>
          <SectionTitle className="mt-6">Litsenziyalar</SectionTitle>
          <Group>
            {licenses.map(([name, url]) => (
              <Row
                key={name}
                title={name}
                subtitle={url.replace(/^https?:\/\//, '')}
                right={<ExternalLink className="size-4 shrink-0 text-faint" />}
                chevron={false}
                onClick={() => openLink(url)}
              />
            ))}
          </Group>
        </>
      )}
    </Page>
  );
}
