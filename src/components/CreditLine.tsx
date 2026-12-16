import type { TableCredit } from '../model/types';
import { assetUrl } from '../examples';

/** Shown above an example table and everything made from it, so the data's authors stay credited. */
export function CreditLine({ credit }: { credit: TableCredit }) {
  return (
    <p className="credit-line">
      <span>
        Example data from <cite>{credit.example}</cite>, by {credit.author}.
      </span>{' '}
      <a href={assetUrl(credit.licenseFile)} target="_blank" rel="noreferrer">
        {credit.license} license
      </a>
      <a href={credit.sourceUrl} target="_blank" rel="noreferrer">
        Original file
      </a>
    </p>
  );
}
