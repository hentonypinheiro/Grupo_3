import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const { eventId, faceDescriptor } = await request.json()

    if (!eventId || !faceDescriptor) {
      return NextResponse.json(
        { error: 'Event ID and face descriptor are required' },
        { status: 400 }
      )
    }

    // Get all photos from the event that have face descriptors
    const photos = await prisma.photo.findMany({
      where: {
        eventId,
        faceDescriptors: {
          not: null,
        },
      },
    })

    // Calculate similarity and filter matches
    const matches = photos
      .map((photo) => {
        if (!photo.faceDescriptors) return null

        const descriptors = JSON.parse(photo.faceDescriptors)
        
        // Calculate Euclidean distance for each face in the photo
        const distances = descriptors.map((desc: number[]) => {
          let sum = 0
          for (let i = 0; i < desc.length; i++) {
            sum += Math.pow(desc[i] - faceDescriptor[i], 2)
          }
          return Math.sqrt(sum)
        })

        // Get the minimum distance (best match)
        const minDistance = Math.min(...distances)
        
        // Convert distance to similarity (0-1, where 1 is perfect match)
        const similarity = 1 / (1 + minDistance)

        return {
          photo: {
            id: photo.id,
            filename: photo.filename,
            path: photo.path,
            thumbnail: photo.thumbnail,
          },
          similarity,
          distance: minDistance,
        }
      })
      .filter((match): match is NonNullable<typeof match> => match !== null)
      .filter((match) => match.distance < 0.6) // Threshold for face matching
      .sort((a, b) => a.distance - b.distance)

    return NextResponse.json({ matches })
  } catch (error) {
    console.error('Face search error:', error)
    return NextResponse.json(
      { error: 'Failed to search faces' },
      { status: 500 }
    )
  }
}
