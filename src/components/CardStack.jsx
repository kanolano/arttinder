import ArtCard from './ArtCard.jsx'

const VISIBLE_CARDS = 3

export default function CardStack({ queue, onCommit, onInspect, topCardRef }) {
  return (
    <div className="stack">
      {queue.slice(0, VISIBLE_CARDS).map((artwork, index) => (
        <ArtCard
          key={artwork.id}
          ref={index === 0 ? topCardRef : null}
          artwork={artwork}
          isTop={index === 0}
          depth={index}
          onCommit={onCommit}
          onInspect={onInspect}
        />
      ))}
    </div>
  )
}
