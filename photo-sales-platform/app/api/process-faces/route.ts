import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const user = await getSession()

    if (!user || user.role !== 'photographer') {
      return NextResponse.json(
        { error: 'Not authorized' },
        { status: 403 }
      )
    }

    const { photoId, faceDescriptors } = await request.json()

    if (!photoId || !faceDescriptors) {
      return NextResponse.json(
        { error: 'Photo ID and face descriptors are required' },
        { status: 400 }
      )
    }

    // Update photo with face descriptors
    const photo = await prisma.photo.update({
      where: { id: photoId },
      data: {
        faceDescriptors: JSON.stringify(faceDescriptors),
      },
    })

    return NextResponse.json({ success: true, photo })
  } catch (error) {
    console.error('Process faces error:', error)
    return NextResponse.json(
      { error: 'Failed to process faces' },
      { status: 500 }
    )
  }
}
