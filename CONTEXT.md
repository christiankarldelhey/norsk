# Norsk

Norsk helps a household evaluate where in Norway to live by comparing employment opportunities and rental costs in one geographic view.

## Language

**Listing**:
A map-visible opportunity that can be inspected in the sidebar. A Listing is either a Job Posting, a Rental Listing, or an Employer Lead.
_Avoid_: pin, marker, result, video

**Listing Category**:
The top-level classification of a Listing: employment or rental.
_Avoid_: topic, search type, type

**Listing Search**:
A temporary view of existing Listings selected by a text query. Listing Search does not change a Listing's Listing Category and is not itself a Listing Category.
_Avoid_: search category, result type

**Search Result**:
A Listing included in the active Listing Search. A Search Result remains a Job Posting or Rental Listing and does not acquire a separate Listing Category.
_Avoid_: result listing, search item

**Favorite Listing**:
A Listing marked by the user for personal follow-up. Favorite status is a user-specific annotation on the same Listing, not a separate Listing Category or a copy of the Listing.
_Avoid_: saved item, liked listing, bookmark

**Archived Favorite Listing**:
A Favorite Listing whose source advertisement is no longer active but whose last stored Listing information is preserved for reference. It is the same Listing in an unavailable state, not a new active opportunity.
_Avoid_: expired favorite, disabled listing, zombie listing

**Listing Application Status**:
The personal follow-up stage of a Listing: none, applied, in progress, or rejected. Applied means the user has contacted the employer or housing advertiser; in progress means the other party has responded and acceptance is still being determined; rejected means the application is no longer being pursued. It is a user-specific annotation on the same Listing, independent of its Listing Category and Favorite status.
_Avoid_: application state, offer status, cancellation

**Job Posting**:
A concrete employment opportunity advertised for a location in Norway.
_Avoid_: job, vacancy, position, employment ad

**Rental Listing**:
A concrete housing rental opportunity advertised for a location in Norway.
_Avoid_: rental, accommodation, property, housing ad

**Listing Source**:
The original publication channel of a Listing: EURES, FINN.no, Airbnb, Marcos Perren, or another channel.
_Avoid_: provider, API, feed

**Employer Lead**:
A potential employer contact used for direct prospecting, originating from the Marcos Perren Listing Source. An Employer Lead belongs to the employment Listing Category but is not a Job Posting: no vacancy has been advertised and the employer may not be hiring. Employer Leads are hidden unless the Marcos Perren Listing Source is explicitly selected. When a Job Posting refers to the same employer, the Job Posting takes precedence and the Employer Lead is presented as secondary context for as long as the Job Posting is active.
_Avoid_: cold contact, prospect pin, lead listing

**Job Category**:
The role-based classification of a Job Posting, such as cleaning, kitchen work, waiting tables, sales, logistics, care work, or construction. It describes the work the person would perform and is distinct from the employer's industry and from the top-level Listing Category.
_Avoid_: job type, occupation filter, sector

**EURES-Linked FINN Job Posting**:
A Job Posting whose usable full text comes from FINN.no because EURES publishes only a short notice pointing to that FINN advertisement. Its Listing Source is FINN.no, but it retains the EURES reference as provenance so refresh jobs are not mistaken for independent FINN filter results or duplicates.
_Avoid_: cross-posted job, duplicate source, mixed listing

**Original Listing Text**:
The title, occupation, and description of a Listing in the language in which the source published it.
_Avoid_: source copy, raw text

**Spanish Listing Text**:
The Spanish presentation of a Listing's title, occupation, and description used by default for Spanish-speaking users. It is a presentation of the same Listing, not a separate Listing, and does not replace the Original Listing Text.
_Avoid_: translated copy, localized listing

**Location**:
The normalized geographic identity of a Listing, including coordinates and, when known, city, municipality, region, and location precision.
_Avoid_: place, address, map point

**Listing Zone**:
A curated geographic area used to filter and compare Listings. A Listing Zone is derived from a Listing's Location and represents a practical labor-and-housing area rather than a strict administrative boundary; for example, Oslo is grouped with surrounding commuter areas while Lofoten is treated as a distinct area.
_Avoid_: province filter, city filter, administrative region

**Exact Location**:
A Location whose coordinates identify the advertised place closely enough to compare it with nearby opportunities.
_Avoid_: precise coordinates, verified point

**Approximate Location**:
A Location whose coordinates represent a nearby city, municipality, or area rather than the exact advertised place.
_Avoid_: guessed location, fuzzy point

**Temporary Rental**:
A Rental Listing intended for a stay of up to six months.
_Avoid_: short stay, temporary housing, vacation rental

**Long-Term Rental**:
A Rental Listing intended for more than six months or without a defined end date.
_Avoid_: fixed rental, permanent rental, normal rental

**Estimated Monthly Rent**:
The normalized monthly cost in Norwegian kroner for a Rental Listing when it can be calculated reasonably from source information. It is absent when the cost cannot be compared reliably.
_Avoid_: normalized price, monthly price, rent estimate
