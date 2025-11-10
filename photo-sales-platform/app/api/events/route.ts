import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { nanoid } from 'nanoid'

export async function GET() {
  try {
    const user = await getSession()

    if (!user) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401 }
      )
    }

    const events = await prisma.event.findMany({
      where: { photographerId: user.id },
      include: {
        _count: {
          select: { photos: true, purchases: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ events })
  } catch (error) {
    console.error('Get events error:', error)
    return NextResponse.json(
      { error: 'Failed to get events' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSession()

    if (!user || user.role !== 'photographer') {
      return NextResponse.json(
        { error: 'Not authorized' },
        { status: 403 }
      )
    }

    const { name, description, date, pricePerPhoto } = await request.json()

    if (!name || !date || !pricePerPhoto) {
      return NextResponse.json(
        { error: 'Name, date, and price per photo are required' },
        { status: 400 }
      )
    }

    const shareLink = nanoid(10)

    const event = await prisma.event.create({
      data: {
        name,
        description,
        date: new Date(date),
        pricePerPhoto: parseFloat(pricePerPhoto),
        shareLink,
        photographerId: user.id,
      },
    })

    return NextResponse.json({ event })
  } catch (error) {
    console.error('Create event error:', error)
    return NextResponse.json(
      { error: 'Failed to create event' },
      { status: 500 }
    )
  }
}
