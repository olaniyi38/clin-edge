import { Autoplay, FreeMode } from 'swiper/modules'
import { Swiper, SwiperSlide } from 'swiper/react'
import { FaQuoteRight, FaStar } from 'react-icons/fa6'
import 'swiper/css'
import 'swiper/css/free-mode'
import styles from './style.module.css'

type Testimonial = {
  quote: string
  name: string
  role: string
  featured?: boolean
}

const testimonials: Testimonial[] = [
  {
    quote:
      'I had the privilege of working closely with Pharm. Dele Alao during his time at Merit Healthcare Limited, where he served with distinction as both Area Manager and our pioneering Product Manager. Dele consistently demonstrated exceptional professionalism, strategic marketing insight, and a deep understanding of pharmaceutical products and therapeutics.',
    name: 'Dr. Lolu Ojo',
    role: 'Managing Director/CEO, Merit Healthcare Limited',
  },
  {
    quote:
      'Beyond delivering outstanding commercial results, he distinguished himself as a builder of people, mentoring and developing colleagues whose contributions continue to benefit the organisation today.',
    name: 'Dr. Lolu Ojo',
    role: 'Managing Director/CEO, Merit Healthcare Limited',
    featured: true,
  },
  {
    quote:
      'I have no doubt that the same expertise, and passion for excellence will make ClinEdge Pharma Solutions a trusted partner for organisations seeking sustainable growth and impactful pharmaceutical marketing solutions.',
    name: 'Dr. Lolu Ojo',
    role: 'Managing Director/CEO, Merit Healthcare Limited',
  },
  {
    quote:
      'I had the privilege of working closely with Pharm. Dele Alao for several years across two organizations and consistently found him to be dedicated, teachable, and results-driven.',
    name: 'Former Colleague',
    role: 'Industry Professional',
  },
]

export function Testimonials() {
  const displayTestimonials = [...testimonials, ...testimonials]

  return (
    <section className={styles.TestimonialsSection} id="testimonials" aria-labelledby="testimonials-heading">
      <div className={styles.Header}>
        <div>
          <p className={styles.Eyebrow}>
            <span> T </span>
            Testimonials
          </p>
          <h2 id="testimonials-heading">Results That Speak For Themselves</h2>
        </div>
        <p className={styles.Intro}>
          Every successful pharmaceutical partnership begins with trust. These testimonials
          capture the strategic insight, product understanding, and people-building expertise
          behind ClinEdge Pharma Solutions.
        </p>
      </div>

      <Swiper
        modules={[Autoplay, FreeMode]}
        slidesPerView="auto"
        spaceBetween={30}
        loop
        grabCursor
        freeMode
        autoplay={{
          delay: 2800,
          disableOnInteraction: false,
          pauseOnMouseEnter: true,
        }}
        className={styles.Slider}
      >
        {displayTestimonials.map((testimonial, index) => (
          <SwiperSlide className={styles.Slide} key={`${testimonial.name}-${index}`}>
            <article className={`${styles.Card} ${testimonial.featured ? styles.FeaturedCard : ''}`}>
              <div className={styles.Stars} aria-label="Five star testimonial">
                <FaStar />
                <FaStar />
                <FaStar />
                <FaStar />
                <FaStar />
              </div>
              <p className={styles.Quote}>{testimonial.quote}</p>
              <div className={styles.Footer}>
                <div className={styles.Avatar} aria-hidden="true">
                  <span />
                </div>
                <div className={styles.Author}>
                  <strong>{testimonial.name}</strong>
                  <span>{testimonial.role}</span>
                </div>
                <FaQuoteRight className={styles.QuoteIcon} aria-hidden="true" />
              </div>
            </article>
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  )
}
